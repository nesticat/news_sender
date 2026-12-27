import hashlib
import json
import sys
from html.parser import HTMLParser
import xml.etree.ElementTree as ET
from datetime import datetime, timezone
from email.utils import parsedate_to_datetime
from pathlib import Path
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parents[1]
SOURCES = ROOT / "sources.json"
OUTPUT = ROOT / "data" / "news.json"
MAX_ITEMS = 120
MAX_ITEMS_PER_SOURCE = 30

CATEGORY_COVER = {
    "IT·개발": "news",
    "뉴스": "news",
    "제품 출시": "product",
    "연구 주제": "research",
    "특허": "patent",
    "기사": "article",
    "커뮤니티": "community",
    "기타": "news"
}


class JsonLdParser(HTMLParser):
    def __init__(self):
        super().__init__()
        self._capture = False
        self._parts = []
        self.scripts = []

    def handle_starttag(self, tag, attrs):
        if tag == "script" and dict(attrs).get("type", "").lower().startswith("application/ld+json"):
            self._capture = True
            self._parts = []

    def handle_data(self, data):
        if self._capture:
            self._parts.append(data)

    def handle_endtag(self, tag):
        if tag == "script" and self._capture:
            self.scripts.append("".join(self._parts))
            self._capture = False


def find_published_date(value):
    if isinstance(value, dict):
        date = value.get("datePublished")
        if isinstance(date, str):
            return date
        for child in value.values():
            result = find_published_date(child)
            if result:
                return result
    elif isinstance(value, list):
        for child in value:
            result = find_published_date(child)
            if result:
                return result
    return ""


def fetch_article_published_date(url):
    try:
        request = Request(url, headers={"User-Agent": "NewsHub/1.0", "Accept": "text/html"})
        with urlopen(request, timeout=15) as response:
            document = response.read(2_000_000).decode("utf-8", errors="replace")
        parser = JsonLdParser()
        parser.feed(document)
        for script in parser.scripts:
            try:
                date = find_published_date(json.loads(script))
            except json.JSONDecodeError:
                continue
            if date:
                return date
    except Exception as exc:
        print(f"게시일 확인 실패: {url} - {exc}", file=sys.stderr)
    return ""


def iso_date(value):
    if not value:
        return datetime.now(timezone.utc).isoformat()
    try:
        parsed = datetime.fromisoformat(value.replace("Z", "+00:00"))
    except ValueError:
        try:
            parsed = parsedate_to_datetime(value)
        except (TypeError, ValueError):
            return datetime.now(timezone.utc).isoformat()
    parsed = parsed if parsed.tzinfo else parsed.replace(tzinfo=timezone.utc)
    return parsed.astimezone(timezone.utc).isoformat()


def local_name(tag):
    return tag.rsplit("}", 1)[-1]


def child_text(element, name):
    for child in element:
        if local_name(child.tag) == name:
            return child.text or ""
    return ""


def feed_entries(root):
    if local_name(root.tag) == "rss":
        channel = next((child for child in root if local_name(child.tag) == "channel"), None)
        entries = [child for child in channel if local_name(child.tag) == "item"] if channel is not None else []
    else:
        entries = [child for child in root if local_name(child.tag) == "entry"]
    parsed = []
    for entry in entries:
        fields = {local_name(child.tag): child for child in entry}
        title = clean_summary(child_text(entry, "title"))
        summary = child_text(entry, "description") or child_text(entry, "summary") or child_text(entry, "content")
        url = ""
        link = fields.get("link")
        if link is not None:
            url = link.attrib.get("href", "") or link.text or ""
            for candidate in entry:
                if local_name(candidate.tag) == "link" and candidate.attrib.get("rel", "alternate") == "alternate" and candidate.attrib.get("href"):
                    url = candidate.attrib["href"]
                    break
        published = child_text(entry, "pubDate") or child_text(entry, "published") or child_text(entry, "updated")
        parsed.append({
            "title": title,
            "summary": clean_summary(summary),
            "url": url.strip(),
            "published": published.strip()
        })
    return parsed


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


def collect():
    sources = json.loads(SOURCES.read_text(encoding="utf-8"))
    items = []
    existing = []
    if OUTPUT.exists():
        try:
            existing = json.loads(OUTPUT.read_text(encoding="utf-8")).get("items", [])
        except Exception:
            existing = []
    known_dates = {item.get("id"): item.get("publishedAt", "") for item in existing if item.get("id")}

    for source in sources:
        try:
            request = Request(source["rss"], headers={"User-Agent": "NewsHub/1.0"})
            with urlopen(request, timeout=20) as response:
                root = ET.fromstring(response.read())
        except Exception as exc:
            print(f"수집 실패: {source['name']} - {exc}", file=sys.stderr)
            continue

        source_items = []
        for entry in feed_entries(root):
            title = entry["title"]
            url = entry["url"]
            summary = entry["summary"]
            published = entry["published"]
            if not title or not url:
                continue

            item_id = dedupe_key(title, url)
            if not published and source.get("fetch_article_date"):
                published = known_dates.get(item_id) or fetch_article_published_date(url)
                if not published:
                    continue

            category = source["category"]
            text = f"{title} {summary}".lower()
            if source.get("classify_by_keywords", True):
                if "특허" in text:
                    category = "특허"
                elif "출시" in text or "발표" in text:
                    category = "제품 출시"
                elif "연구" in text or "논문" in text:
                    category = "연구 주제"

            source_items.append({
                "id": item_id,
                "category": category,
                "title": title,
                "summary": summary or title,
                "source": source["name"],
                "publishedAt": iso_date(published),
                "url": url,
                "coverType": CATEGORY_COVER[category],
                "tags": []
            })

        items.extend(sorted(source_items, key=lambda item: item["publishedAt"], reverse=True)[:MAX_ITEMS_PER_SOURCE])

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

    combined = deduplicated + [item for item in existing if item.get("id") not in seen][:20]
    combined = sorted(combined, key=lambda value: value.get("publishedAt", ""), reverse=True)
    by_source = {}
    for item in combined:
        source = item.get("source", "기타")
        source_items = by_source.setdefault(source, [])
        if len(source_items) < MAX_ITEMS_PER_SOURCE:
            source_items.append(item)

    balanced_items = []
    for item_index in range(MAX_ITEMS_PER_SOURCE):
        for source_items in by_source.values():
            if item_index < len(source_items):
                balanced_items.append(source_items[item_index])
                if len(balanced_items) == MAX_ITEMS:
                    break
        if len(balanced_items) == MAX_ITEMS:
            break
    balanced_items.sort(key=lambda value: value.get("publishedAt", ""), reverse=True)
    combined = balanced_items

    payload = {
        "updatedAt": datetime.now(timezone.utc).isoformat(),
        "items": combined
    }
    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    OUTPUT.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"수집 완료: {len(deduplicated)}건 신규 반영")


if __name__ == "__main__":
    collect()
