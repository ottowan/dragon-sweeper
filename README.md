# Dragon Sweeper

เปิดหินหาอาหาร หลบระเบิด เลี้ยงมังกรให้โตก่อนเพื่อน 2–6 คน เล่นกับบอทได้ กติกาอยู่ใน [docs/GAME_RULES.md](docs/GAME_RULES.md)

- เปิดเกม: `docker compose up -d --build --wait` แล้วเข้า http://localhost:8089
- เทสต์เซิร์ฟเวอร์: `cd backend && go test ./...`
- เทสต์หน้าจอ: `cd frontend && npm test` และ `npm run test:e2e` (ตั้ง `GAME_URL` เพื่อชี้ไปที่อื่น)
- จำลองเกมด้วยบอท: `cd backend && go run ./cmd/sim`
- วาด sprite ใหม่: `node art/bake.mjs frontend/package.json <โฟลเดอร์ png>` แล้ว `python art/pack.py <โฟลเดอร์ png> frontend/public/sprites`

## มังกรที่วาดด้วย Gemini

ครบทั้ง 6 ธาตุ ภาพต้นฉบับอยู่ใน `art/source` สร้าง sprite ใหม่ด้วย `python art/paint.py fire frontend/public/sprites` (ธาตุอื่นเปลี่ยนชื่อเป็น `water` `earth` `wind` `light` หรือ `dark`) (ต้องมี Pillow, numpy, opencv) แล้วเพิ่มเลข `VERSION` ใน `frontend/src/Dragon.tsx` ถ้าแผ่นไหนยังไม่มี จะใช้ท่าจากภาพ `-ref` แทนไปก่อน
