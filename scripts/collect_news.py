import hashlib
import json
import sys
import xml.etree.ElementTree as ET
from datetime import datetime, timezone
from email.utils import parsedate_to_datetime
from pathlib import Path
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parents[1]
SOURCES = ROOT / "sources.json"
OUTPUT = ROOT / "data" / "news.json"
MAX_ITEMS = 120

CATEGORY_COVER = {
    "뉴스": "news",
    "제품 출시": "product",
    "연구 주제": "research",
    "특허": "patent",
    "기사": "article",
    "커뮤니티": "community",
    "기타": "news"
}


def iso_date(value):
    if not value:
        return datetime.now(timezone.utc).isoformat()
    try:
        parsed = parsedate_to_datetime(value)
        return parsed.isoformat() if parsed.tzinfo else parsed.replace(tzinfo=timezone.utc).isoformat()
    except Exception:
        return datetime.now(timezone.utc).isoformat()


def clean_summary(value):
    if not value:
        return ""
    import html
    import re
    value = html.unescape(value)
    value = re.sub(r"<[^>]+>", " ", value)
    value = re.sub(r"\s+", " ", value).strip()
    return (value[:180] + "…") if len(value) > 180 else value


def dedupe_key(title, url):
    import re
    normalized = re.sub(r"[^가-힣a-zA-Z0-9]+", "", title.lower())
    return hashlib.sha1((normalized + "|" + url.split("?")[0]).encode("utf-8")).hexdigest()


def xml_text(element, name):
    child = element.find(name)
    if child is None:
        return ""
    return clean_summary(child.text or "")


def collect():
    sources = json.loads(SOURCES.read_text(encoding="utf-8"))
    items = []

    for source in sources:
        try:
            request = Request(source["rss"], headers={"User-Agent": "NewsHub/1.0"})
            with urlopen(request, timeout=20) as response:
                root = ET.fromstring(response.read())
        except Exception as exc:
            print(f"수집 실패: {source['name']} - {exc}", file=sys.stderr)
            continue

        for entry in root.findall("./channel/item"):
            title = xml_text(entry, "title")
            url = xml_text(entry, "link")
            summary = xml_text(entry, "description")
            published = xml_text(entry, "pubDate")
            if not title or not url:
                continue

            category = source["category"]
            text = f"{title} {summary}".lower()
            if "특허" in text:
                category = "특허"
            elif "출시" in text or "발표" in text:
                category = "제품 출시"
            elif "연구" in text or "논문" in text:
                category = "연구 주제"

            items.append({
                "id": dedupe_key(title, url),
                "category": category,
                "title": title,
                "summary": summary or title,
                "source": source["name"],
                "publishedAt": iso_date(published),
                "url": url,
                "coverType": CATEGORY_COVER[category],
                "tags": []
            })

    seen = set()
    deduplicated = []
    for item in sorted(items, key=lambda value: value["publishedAt"], reverse=True):
        key = dedupe_key(item["title"], item["url"])
        if key in seen:
            continue
        seen.add(key)
        deduplicated.append(item)

    if not deduplicated:
        print("수집된 항목이 없어 기존 파일을 유지합니다.")
        return

    existing = []
    if OUTPUT.exists():
        try:
            existing = json.loads(OUTPUT.read_text(encoding="utf-8")).get("items", [])
        except Exception:
            existing = []

    existing_by_id = {item.get("id") for item in existing}
    combined = deduplicated + [item for item in existing if item.get("id") not in seen][:20]
    combined = sorted(combined, key=lambda value: value.get("publishedAt", ""), reverse=True)[:MAX_ITEMS]

    payload = {
        "updatedAt": datetime.now(timezone.utc).isoformat(),
        "items": combined
    }
    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    OUTPUT.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"수집 완료: {len(deduplicated)}건 신규 반영")


if __name__ == "__main__":
    collect()
