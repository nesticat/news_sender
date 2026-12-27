# News Hub

주제별 실시간 소식을 최신순으로 제공하는 정적 웹 MVP입니다.

## 로컬 실행

```bash
python3 -m http.server 4173
```

## 소식 수집

```bash
python3 scripts/collect_news.py
```

수집 대상은 `sources.json`에서 관리하며 결과는 `data/news.json`에 저장됩니다.

## 배포

GitHub Pages에서 자동 배포하며 GitHub Actions가 2시간마다 RSS 수집과 정적 사이트 배포를 수행합니다.
