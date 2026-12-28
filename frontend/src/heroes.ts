// Same order as Heroes and Elements on the server.
export const heroes = [
  { key: "fire", name: "Ember", element: "ไฟ", skill: "อุ่นไข่", text: "มังกรเราโตขึ้นทันที", prank: false },
  { key: "water", name: "Marin", element: "น้ำ", skill: "ฟองน้ำแข็ง", text: "แช่แข็งมังกรเพื่อน ตาหน้าป้อนไม่ได้", prank: true },
  { key: "earth", name: "Sylvan", element: "ดิน", skill: "เกราะราก", text: "เจอระเบิดครั้งต่อไป รูนในมือไม่หาย", prank: false },
  { key: "wind", name: "Zephyr", element: "ลม", skill: "ลมสลับ", text: "สลับรูนทั้งมือกับเพื่อน", prank: true },
  { key: "light", name: "Sol", element: "แสง", skill: "ส่องแสง", text: "แอบดูใต้หิน 1 แผ่น เห็นคนเดียว", prank: false },
  { key: "dark", name: "Nyx", element: "มืด", skill: "แอบกิน", text: "กินรูนในมือเพื่อน 1 อัน", prank: true },
] as const;
export const [EMBER, MARIN, SYLVAN, ZEPHYR, SOL, NYX] = [0, 1, 2, 3, 4, 5];
export const CURSE = -1;
export const face = (hero: number) => `/heroes/${heroes[hero].key}-face.webp`;
export const runeArt = (rune: number) => `/tiles/${heroes[rune].key}.webp`;
export const stages = ["ไข่", "ตัวเล็ก", "วัยรุ่น", "เต็มวัย"];
