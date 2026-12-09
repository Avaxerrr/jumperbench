import type { NormalizedBoard } from "../../schema.js";
import { PART_ICONS } from "../iconCatalog.js";
import type { ComponentDefinition, ComponentTemplate, PartSimulationModel } from "../types.js";

const rows = (board: NormalizedBoard) => board.props?.tieRows === 63 ? 63 : 30;
const rails = (board: NormalizedBoard) => rows(board) === 63 ? 50 : 25;
function groups(board: NormalizedBoard): string[][] {
  const present = new Set(board.pins.map(p => p.id));
  const sets = Array.from({ length: rows(board) }, (_, i) => [
    [..."ABCDE"].map(c => `${c}${i + 1}`), [..."FGHIJ"].map(c => `${c}${i + 1}`),
  ]).flat();
  for (const rail of ["LP", "LN", "RP", "RN"]) {
    const count = rails(board), split = count === 50 ? 25 : count;
    for (let start = 1; start <= count; start += split) sets.push(Array.from({ length: split }, (_, i) => `${rail}${start + i}`));
  }
  return sets.map(g => g.filter(id => present.has(id))).filter(g => g.length > 1);
}
const bonds = (board: NormalizedBoard) => groups(board).flatMap(g => g.slice(1).map(id => [g[0]!, id] as const));
const simulation: PartSimulationModel = {
  connections: () => [], continuity: () => [], stamp: () => {},
};
const templates: ComponentTemplate[] = [30,63].map(count => ({
  templateId: count === 30 ? "breadboard-400" : "breadboard-830-split", category: "connector",
  label: count === 30 ? "400-point breadboard" : "830-point split-rail breadboard",
  shortDesc: "Five-hole row strips; four separate rails · generic reference layout",
  spec: { name: count === 30 ? "400-point breadboard" : "830-point split-rail breadboard", kind: "breadboard", props: { tieRows: count },
    pins: { left: Array.from({ length: count }, (_, i) => [..."ABCDEFGHIJ"].map(c => ({ id: `${c}${i + 1}`, label: `${c}${i + 1}`, role: "other" as const }))).flat(),
      right: ["LP","LN","RP","RN"].flatMap(rail => Array.from({ length: count === 30 ? 25 : 50 }, (_, i) => ({ id: `${rail}${i+1}`, label: `${rail}${i+1}`, role: "other" as const, note: "Independent rail segment; labels are logical references, not a voltage source or implicit ground." }))),
    },
  },
}));
export const definition: ComponentDefinition = {
  kind: "breadboard", label: "Solderless breadboard", category: "connector", icon: PART_ICONS.connector,
  frameless: true,
  simulation, bonds, templates,
  measure: board => ({ width: Math.max(400,board.sizeMode === "custom" ? board.customWidth ?? 400 : 400), height: Math.max(rows(board)*18+104,board.sizeMode === "custom" ? board.customHeight ?? rows(board)*20+104 : rows(board)*20+104) }),
  terminals: { fixed: true, hideLabels: true, positions: (board,size) => Object.fromEntries(board.pins.map(p => {
    const match = p.id.match(/^([A-J]|LP|LN|RP|RN)(\d+)$/)!;
    const col=match[1]!, n=Number(match[2]), signal=col.length===1, i="ABCDEFGHIJ".indexOf(col);
    const relX=signal ? 70+i*20+(i>=5?40:0) : ({LP:20,LN:40,RP:340,RN:360}[col] ?? 20);
    const y=size.headerHeight+32+(n-1)/(signal?rows(board)-1:rails(board)-1)*(size.height-size.headerHeight-64);
    return [p.id,{x:relX/400*size.width,y,dx:relX<200?-1:1,dy:0}];
  })) },
  renderGlyph: pb => {
    const {x,y,width:w,height:h}=pb.rect, bodyY=y+pb.headerHeight;
    const letters=[..."ABCDEFGHIJ"].map((c,i)=>`<text x="${x+(70+i*20+(i>=5?40:0))/400*w}" y="${bodyY+16}" text-anchor="middle" font-size="10" fill="#334155">${c}</text>`).join("");
    const numbers=Array.from({length:rows(pb.board)},(_,i)=>{
      const py=bodyY+32+i/(rows(pb.board)-1)*(h-pb.headerHeight-64);
      return [55,315].map(px=>`<text x="${x+px/400*w}" y="${py+3}" text-anchor="middle" font-size="9" fill="#475569">${i+1}</text>`).join("");
    }).join("");
    const railMarks=["LP","LN","RP","RN"].map((name,i)=>{
      const px=x+[20,40,340,360][i]!/400*w,color=i%2===0?"#DC2626":"#2563EB";
      const segments=rails(pb.board)===50?[[bodyY+32,y+h/2-10],[y+h/2+10,y+h-32]]:[[bodyY+32,y+h-32]];
      return `<text x="${px}" y="${bodyY+16}" text-anchor="middle" font-size="8" fill="${color}">${name}</text>`+segments.map(([a,b])=>`<line x1="${px-9}" y1="${a}" x2="${px-9}" y2="${b}" stroke="${color}" stroke-width="1.2"/>`).join("");
    }).join("");
    return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="12" fill="#E7E5E4" stroke="#A8A29E"/><rect x="${x+w*.46}" y="${bodyY+22}" width="${w*.08}" height="${h-pb.headerHeight-44}" rx="5" fill="#C7C4C0"/>${letters}${numbers}${railMarks}`;
  },
  guide: { kind: "breadboard", title: "Breadboard connections", designator: "BB", category: "passive",
    summary: "A–E and F–J are separate five-hole strips for each numbered row. Rails are independent from row strips and each other.",
    howItWorks: "LP/LN are left rails; RP/RN are right rails. The 400-point reference has 25 holes per continuous rail. The 830-point reference splits each 50-hole rail between 25 and 26. Positive/negative markings do not create supplies or grounds.",
    pinGuide: [{ pin: "A1..J30 / A1..J63", cue: "Example A1–E1 are bonded; F1–J1 are bonded separately. Row1 is isolated from row2." }, { pin: "LP / LN / RP / RN", cue: "Four independent rails; on the 830-point split model both halves are isolated. Add jumpers deliberately." }],
    tips: ["This is an explicitly defined generic layout. Commercial boards can have different rail splits and numbering; verify their continuity before building.","Each connection uses a small DC resistance; no contact current, capacitance or thermal model is asserted."], properties: [],
  },
};
