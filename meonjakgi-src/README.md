# 먼작기 원본

배포 파일 `../meonjakgi/index.html`을 만드는 원본이에요.

- `template.html`: 화면 코드. 문제 데이터 자리는 비어 있어요.
- `build.py`, `xlsxdata.py`: 엑셀 데이터를 template에 채워 한 장짜리 HTML을 만들어요.
- `data.xlsx`, `primer_supabase.json`: 공개 저장소에 올리지 않아요(.gitignore). 맥의 이 폴더에만 둬요.

## 빌드

```bash
cd meonjakgi-src
pip3 install openpyxl   # 처음 한 번만
python3 build.py 261209a
cp out/biochemistry-nje-261209a.html ../meonjakgi/index.html
```

태그는 `TZ=Asia/Seoul date +%y%m%d` 날짜 뒤에 a, b, c를 붙여요.
