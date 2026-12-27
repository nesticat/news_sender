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

GeekNews의 공개 Atom 피드를 IT·개발 소식의 주요 출처로 사용합니다. CNN은 CNN 도메인 한정 Google News 검색 피드, 연합뉴스는 공식 RSS, Reddit은 Google News가 색인한 `r/programming` 글을 수집합니다. Reddit 직접 RSS는 현재 수집 환경에서 429/403으로 막혀 있고, Google News에서도 `r/programming` 글 일부만 확인되어 Reddit 전체 게시물을 가져오는 것은 아닙니다. RSS 2.0과 Atom을 모두 수집하며, 한 출처가 전체 목록을 독점하지 않도록 출처별 최대 30건, 전체 최대 120건으로 제한합니다. 피드 검색은 수집된 데이터의 제목·요약·출처·태그를 대상으로 동작합니다.

### 개인 블로그와 다른 RSS/Atom 추가

`sources.json`에 피드 항목을 추가하고 GitHub에 푸시하면 자동 수집 대상에 포함됩니다. 피드 URL은 블로그의 RSS/Atom 주소여야 합니다.

```json
{
	"name": "내가 읽는 블로그",
	"category": "IT·개발",
	"rss": "https://blog.example.com/feed.xml",
	"classify_by_keywords": false
}
```

연합뉴스는 [RSS 이용 안내](https://www.yna.co.kr/rss/index)에 비상업적 블로그와 개인 용도만 허용한다고 명시합니다. 상업적 서비스로 운영할 경우 사전 허가를 확인하세요. 수집기는 제목·요약·출처와 원문 링크를 제공하며 원문 전문을 저장하지 않습니다.

## 주제 탭 편집

피드 상단의 `편집`을 누르면 기본 주제와 사용자 주제를 삭제할 수 있고, 새 키워드 주제를 추가하거나 탭 표시 여부와 순서를 바꿀 수 있습니다. 새 주제는 제목, 요약, 출처 또는 태그에 키워드가 포함된 소식을 모읍니다. 삭제는 현재 브라우저의 탭 설정에만 적용되며 원본 소식이나 수집 설정은 바꾸지 않습니다. `전체` 탭은 항상 표시되고, 초기화 버튼으로 기본 탭 구성을 복구할 수 있습니다. 설정은 현재 브라우저에 저장됩니다.

현재 선택한 탭도 브라우저에 저장되므로 새로고침하면 같은 주제로 피드를 다시 불러옵니다.

## 배포

GitHub Pages에서 자동 배포하며 GitHub Actions가 2시간마다 RSS 수집과 정적 사이트 배포를 수행합니다.
