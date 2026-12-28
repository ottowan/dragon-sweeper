import { useState } from "react";
import { Dragon } from "./Dragon";
import { heroes, runeArt } from "./heroes";
import { Modal } from "./Modal";

const Runes = ({ of }: { of: number[] }) => (
  <span className="runes">
    {of.map((r, i) => (
      <img key={i} src={runeArt(r)} alt={"รูน" + heroes[r].element} />
    ))}
  </span>
);

export function Guide({ close }: { close: () => void }) {
  const [page, turn] = useState(0);
  const pages = [
    <>
      <div className="art">
        <Dragon colour={0} stage={0} move="idle" />
        <Dragon colour={1} stage={1} move="idle" />
        <Dragon colour={4} stage={2} move="idle" />
        <Dragon colour={5} stage={3} move="idle" />
      </div>
      <h3>เลี้ยงมังกรให้โตก่อนใคร</h3>
      <p>
        ทุกคนมีไข่คนละใบ หาอาหารใต้หินมาป้อน ใครโตถึง <b>24</b> ก่อนชนะ
      </p>
    </>,
    <>
      <div className="art tiles">
        <i className="demo num">2</i>
        <img src={runeArt(2)} alt="รูนดิน" />
        <img src="/tiles/curse.webp" alt="ระเบิด" />
      </div>
      <h3>ถึงตาเรา เปิดหิน 1 แผ่น</h3>
      <p>ตัวเลขบอกว่ารอบตัว 8 ช่องมีระเบิดกี่ลูก เจอรูนได้เก็บเข้ามือ เจอระเบิดรูนในมือหายหมด แต่มังกรไม่หด</p>
    </>,
    <>
      <div className="art">
        <Dragon colour={0} stage={1} move="eat" />
      </div>
      <h3>ป้อนเลย หรือถือไว้ลุ้นต่อ</h3>
      <ul className="meals">
        <li>
          <Runes of={[0, 1]} /> อันละ 2 <b>โต +4</b>
        </li>
        <li>
          <Runes of={[0, 0, 1]} /> สีซ้ำ 2 อัน แถม 3 <b>โต +9</b>
        </li>
        <li>
          <Runes of={[0, 0, 0]} /> สีซ้ำ 3 อัน แถม 6 <b>โต +12</b>
        </li>
      </ul>
      <p>ถือได้ไม่เกิน 4 อัน ครบแล้วป้อนให้เอง</p>
    </>,
    <>
      <h3>สกิล ใช้ได้ 2 ครั้งต่อเกม</h3>
      <ul className="skills">
        {heroes.map((h) => (
          <li key={h.key}>
            <img src={`/heroes/${h.key}-face.webp`} alt="" />
            <span>
              <b>
                {h.name} · {h.skill} {h.prank && <em>แกล้ง</em>}
              </b>
              {h.text}
            </span>
          </li>
        ))}
      </ul>
      <p>กดก่อนเปิดแผ่น ทุกสกิลทำให้มังกรเราโตด้วย ส่วนสกิลแกล้งใช้ได้กับคนที่มังกรโตเท่าเราหรือโตกว่า</p>
    </>,
  ];
  const last = page === pages.length - 1;
  return (
    <Modal title="วิธีเล่น" close={close}>
      <div className="guide" key={page}>
        {pages[page]}
      </div>
      <div className="row">
        <button disabled={!page} onClick={() => turn(page - 1)}>
          ก่อนหน้า
        </button>
        <span>
          {page + 1} / {pages.length}
        </span>
        <button className="go" onClick={() => (last ? close() : turn(page + 1))}>
          {last ? "เข้าใจแล้ว" : "ถัดไป"}
        </button>
      </div>
    </Modal>
  );
}
