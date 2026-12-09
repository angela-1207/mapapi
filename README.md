# 어디까지? 거리 계산기

출발지와 도착지를 OpenStreetMap Nominatim에서 검색하고 두 장소의 좌표 사이 직선거리를 계산하는 정적 웹앱입니다. 선택한 두 장소는 OpenStreetMap 경로 화면에서 확인할 수 있습니다.

## 실행

`index.html`을 브라우저에서 열거나 정적 파일 서버로 제공하면 됩니다. 빌드 단계나 환경변수, Redis, 백엔드 서버가 필요하지 않습니다.

## Vercel 배포

GitHub 저장소에 이 파일들을 올린 뒤 Vercel에서 저장소를 Import합니다. 프레임워크는 **Other**를 선택하고 Build Command와 Output Directory를 비워 두면 정적 파일을 바로 배포할 수 있습니다. 환경변수 설정은 필요하지 않습니다.

## 거리와 지도

거리값은 두 지점 사이의 **직선거리**입니다. 도로 이동 거리는 경로와 이동 수단에 따라 달라지며, 지도 링크를 열어 OpenStreetMap에서 경로를 확인할 수 있습니다.

장소 검색은 브라우저에서 Nominatim 공개 API를 직접 호출합니다. 검색 입력은 디바운스되고 요청 간격은 1.1초 이상으로 제한됩니다. Nominatim의 사용 정책과 용량 제한이 적용되므로 대량 트래픽이 예상되는 서비스에는 적합하지 않을 수 있습니다.

지도 데이터 © [OpenStreetMap 기여자](https://www.openstreetmap.org/copyright).
