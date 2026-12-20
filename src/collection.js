import {wing,additions} from './rooms.js';
import {newSites,upperRooms} from './upper.js';
import {captions} from './statuary.js';
import prints from './loggia-art.json' with {type:'json'};
import labels from './acquisitions.json' with {type:'json'};

export const halls = [
  {
    id: 'sanctum', roman: 'I', name: '天使圣殿', latin: 'Sanctum Angelorum',
    works: [
      {
        id: 'angel', title: '祈祷的奶蛙天使', en: 'The Praying Angel', kind: '雕塑', medium: '三维雕塑 · 仿大理石与鎏金',
        origin: '取材于网络表情《天使模式》',
        note: '双翼张开，手掌合拢。薄薄的金环悬在脑后，正上方留了一颗晨星。请留意嘴角那一道笔直的刻痕。整座殿堂里，只有它没有笑。',
        alt: '一尊合掌仰望的白色奶蛙天使，背后有一圈金色光环和展开的羽翼。', original: 'angel-source',
      },
      {
        id: 'apparition', title: '天使向奶蛙显现', en: 'The Apparition', kind: '绘画', medium: '油画风格',
        origin: '天使显现题材',
        note: '云层裂开，光落在山道上。两位旅人仰头看见天使的脸，才知道天上的居民也长着同样一双眼睛。',
        alt: '金色云隙下，一位长着翅膀的奶蛙天使向路上的两只奶蛙显现。',
      },
      {
        id: 'pieta', title: '圣母怜奶蛙', en: 'Pietà', kind: '绘画', medium: '油画风格',
        origin: '圣母怜子题材',
        note: '圣母垂下头，深蓝的衣褶托住怀中金黄的身体。远处的两位小天使也伸着手，仿佛正估量从哪一边抬起它。',
        alt: '拱顶下，身披蓝袍的圣母奶蛙抱着另一只奶蛙，光从高窗落下。',
      },
    ],
  },
  {
    id: 'genesis', roman: 'II', name: '创世画廊', latin: 'Genesis',
    works: [
      {
        id: 'creation', title: '创造奶蛙', en: 'The Creation of Naiwa', kind: '绘画', medium: '湿壁画风格',
        origin: '取自米开朗基罗《创造亚当》',
        note: '造物主披着红氅，自云中俯身而来。坡上的奶蛙只把手抬到一半。全幅最紧张的地方，恰好容得下两只仍未相接的短指。',
        alt: '奶蛙版创造亚当，左边的奶蛙躺在坡上，右边蓄着白须的造物主奶蛙向它伸手。',
        parallel: ['creation-alt', 'touch'],
      },
      {
        id: 'madonna', title: '宝座上的圣母子', en: 'Madonna Enthroned', kind: '绘画', medium: '金地圣像风格',
        origin: '取自契马布埃《宝座圣母像》',
        note: '金箔般的底色抹去了远近。圣母和圣子正视前方，蓝色披巾之下，一大一小两张脸带着完全相同的肃穆。',
        alt: '金色背景中，一只蓝袍奶蛙怀抱一只更小的奶蛙坐在宝座上。',
      },
      {
        id: 'lisa', title: '蒙娜丽蛙', en: 'La Gioconda', kind: '绘画', medium: '油画风格',
        origin: '取自达·芬奇《蒙娜丽莎》',
        note: '远山仍笼罩在薄雾里，双手依旧交叠。画家把那抹微笑收得极轻，只在两只巨大的眼睛之间，留下一条水平线。',
        alt: '一只留着长发的奶蛙采用蒙娜丽莎的坐姿，双手交叠，身后有山水。',
      },
    ],
  },
  {
    id: 'marble', roman: 'III', name: '胜利之庭', latin: 'Atrium Victoriae',
    works: [
      {
        id: 'nike', title: '萨莫色雷斯的胜利奶蛙', en: 'Winged Victory', kind: '雕塑', medium: '大理石雕塑意象',
        origin: '取自《萨莫色雷斯的胜利女神》',
        note: '海风从船首迎面吹来，把石头吹成了湿透的衣裳。双翼向后舒展，奶蛙昂首向前。迎着这样大的风，它连眼睛也没眨一下。',
        alt: '奶蛙版胜利女神踏上船首，白色羽翼舒展开来，衣褶向后扬起。',
      },
      {
        id: 'charioteer', title: '德尔斐的御者', en: 'Charioteer of Delphi', kind: '雕塑', medium: '青铜雕塑意象',
        origin: '取自《德尔斐御者》',
        note: '长袍的褶线垂直落下，衬出右手那段卷曲的缰绳。马车已不在视野之内，御者仍一丝不苟地盯着前方。',
        alt: '青铜色的奶蛙御者身着长袍，手中仍握着一段缰绳。',
      },
      {
        id: 'augustus', title: '第一门的奥古斯都', en: 'Augustus of Prima Porta', kind: '雕塑', medium: '大理石雕塑意象',
        origin: '取自《第一门的奥古斯都》',
        note: '胸甲上挤满细小的神祇与人物。皇帝举起右臂，人群安静下来。再往上看，它似乎还没想好第一句话。',
        alt: '一尊奶蛙头的罗马皇帝石像，身披浮雕胸甲，向前方伸出右手。',
      },
    ],
  },
  {
    id: 'chapel', roman: 'IV', name: '圣餐礼堂', latin: 'Cena Domini',
    works: [
      {
        id: 'supper', title: '最后的晚餐', en: 'The Last Supper', kind: '绘画', medium: '壁画风格',
        origin: '取自达·芬奇《最后的晚餐》',
        note: '墙壁、窗框和桌沿把目光引向中央沉思的奶蛙。可沿着桌子向右望去，最后一位门徒已率先打破了肃静。',
        alt: '长桌前的奶蛙们议论纷纷，中间一只托着下巴，右边一只捧腹大笑。',
        parallel: ['supper-alt'],
      },
      {
        id: 'return', title: '浪子归来', en: 'The Return', kind: '绘画', medium: '油画风格',
        origin: '取自伦勃朗《浪子回头》',
        note: '父亲的红袍从阴影里垂下，双手搭在归来者的肩头。屋里的人安静地看着，这一次，连奶蛙也收起了笑声。',
        alt: '红袍老人俯身抱住跪在面前的奶蛙，旁观者隐在光线之外。',
      },
      {
        id: 'flame', title: '烛火前的抹大拉', en: 'The Smoking Flame', kind: '绘画', medium: '油画风格',
        origin: '取自乔治·德·拉图尔《油灯前的抹大拉》',
        note: '火焰照亮了头骨、书页和圆鼓鼓的腹部。奶蛙把手搁在头骨上，目光停在一线烛火中。展厅的喧闹，到这里便静了。',
        alt: '奶蛙独坐桌前，手边有头骨和书，微小的火焰照亮了它的脸。',
      },
    ],
  },
];
halls.push({id:'garden',roman:'V',name:'天泉花园',latin:'Hortus',works:[]});
const additional = [
 [
  0,
  "transfiguration",
  "山巅变容",
  "Transfiguration",
  "拉斐尔《基督变容》",
  "上半幅的光芒将白袍托起，下半幅的人群却各自指向别处。要找到同一个方向，仿佛比飞上山顶还难。"
 ],
 [
  0,
  "psyche",
  "丘比蛙与普绪蛙",
  "Cupid and Psyche",
  "卡诺瓦《爱神吻醒普绪克》",
  "两道手臂围成一个圆。两张相似的脸在圆心相遇，石头上生出了一点暖意。",
  "雕塑"
 ],
 [
  0,
  "archangel",
  "大天使长的最后审判",
  "The Archangel",
  "大天使题材",
  "天上与地下各有一只奶蛙。仅凭它们的表情，很难判断哪一位赢得了这场较量。"
 ],
 [
  1,
  "school",
  "雅典学院",
  "The School of Athens",
  "拉斐尔《雅典学院》",
  "视线跟随一重又一重的圆拱来到画面中央。站在两位哲人之间的那个小小身影，似乎有话要说。"
 ],
 [
  1,
  "venus",
  "维纳斯的诞生",
  "Birth of Venus",
  "波提切利《维纳斯的诞生》",
  "海风仍向岸上吹拂，贝壳的边缘刚刚触到浅滩。新生的奶蛙已坐得十分安稳。"
 ],
 [
  1,
  "calling",
  "召唤奶蛙",
  "The Calling",
  "卡拉瓦乔式明暗画法",
  "门外投来的光线穿过人群，照亮桌边一张张微微仰起的脸。被点名的是哪一只？"
 ],
 [
  2,
  "herald",
  "报信的天使",
  "The Herald",
  "Naiwa Hub · 奶天使",
  "一只手高举，另一只手向下。绕过雕座，看白翼怎样从肩背伸出来。",
  "雕塑"
 ],
 [
  2,
  "sentinel",
  "守庭者",
  "The Keeper",
  "Naiwa Hub · 奶蛙",
  "双臂自然垂下，视线越过来客。卸下铠甲、羽翼与缰绳，留下的是众多神像共有的轮廓。",
  "雕塑"
 ],
 [
  3,
  "exodus",
  "奶西分海",
  "Parting the Sea",
  "出埃及题材",
  "红衣的旅人背对我们。两壁海水围出一条路，光线落在远处狭窄的出口。"
 ],
 [
  3,
  "altar",
  "迦密山之火",
  "The Offering",
  "迦密山献祭题材",
  "火柱自天而降，围在祭坛边的众蛙却像在合唱前屏住了呼吸。"
 ],
 [
  3,
  "lament",
  "哀悼",
  "Lamentation",
  "乔托《哀悼基督》",
  "坡道向左下方倾斜，众人的目光也随之落向同一处。天上的小天使张开双手，地上的奶蛙却格外安静。"
 ],
 [
  3,
  "conversion",
  "圣奶蛙归信",
  "Conversion",
  "归信题材",
  "衣袍在风里扬起，金色的光从人群上方落下。一只小小的奶蛙抬头，直视这突如其来的光。"
 ],
 [
  4,
  "ascension",
  "升天之泉",
  "Ascension",
  "Naiwa Hub · 奶神",
  "双臂张开，脚尖相合。沿池岸走一圈，水面和天空里的奶蛙始终保持着相同的距离。",
  "雕塑"
 ]
];
for(const [idx,id,title,en,origin,note,kind='绘画'] of additional){
  halls[idx].works.push({id,title,en,kind,origin,note,medium:kind==='绘画'?'数字绘画':origin.includes('Hub')?'立体造像':'雕塑意象',alt:title+'。'+note});
}
for(const room of wing)halls.push({
 id:room.vault,roman:room.roman,name:room.name,works:[]
});
for(const {key,hall} of additions){
 const art=labels[key];
 halls[hall].works.push({...art,id:key,kind:'绘画',alt:art.title+'。'+art.note,addition:true});
}
for(const room of upperRooms)halls.push({id:room.vault,roman:room.roman,name:room.name,works:[]});
for(const {key:id,hall,level,figure} of newSites){
 let art;
 if(figure){
   const [title,en,material,note,reply]=captions[id];
   art={id,title,en,medium:'三维雕塑 · '+material,origin:'神圣奶蛙博物馆原创造像',kind:'雕塑',note,reply,figure:true,authored:true};
 }else art={id,...prints[id],kind:'绘画'};
 halls[hall].works.push({...art,level,addition:true,alt:art.title+'。'+art.note});
}
export const works = halls.flatMap((hall, hallIndex) => hall.works.map((art, place) => {
  art.level??=0;
  art.figure ||= ['angel','ascension','herald','sentinel'].includes(art.id);
  if(art.kind==='雕塑'&&!art.figure)art.kind='雕塑图像';
  art.hall = hallIndex;
  art.place = place;
  return art;
}));
