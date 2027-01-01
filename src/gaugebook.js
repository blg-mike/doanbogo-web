import { trackAnalytics } from './analytics'
import { pickUpRatio } from './gaugeResults'
import { localizedPrompt, promptLanguages } from './gaugebookPrompts.js'
import { say } from './gaugebookText.js'
import { getLocale, subscribeLocale } from './locales'

const trimmed=v=>String(v??"").trim();
// 바늘 크기는 자유 입력이다. 숫자만 있으면 mm를 붙이고, 그 외에는 입력한 그대로 보여 준다.
export const needleSize=v=>{const text=trimmed(v);return /^\d+(?:[.,]\d+)?$/.test(text)?`${text} mm`:text;};
// 세탁 후에도 같은 코와 단을 재므로, 직전 측정의 코수·단수만 이어받고 길이는 새로 입력한다.
export const washedMeasurement=(previous,blank)=>({...blank,stage:DRY,stitches:previous.stitches,rows:previous.rows});

// 예전에는 혼용률을 한 칸에 자유롭게 적었다. "울 80% 나일론 20%"나 "80% 울, 20% 나일론"처럼 전부 읽히고 합이 100%인 글만 옮기고, 아니면 원문을 남긴다.
const parseFibers=text=>{
 text=trimmed(text);
 const order=/^\d/.test(text)?/(?<percent>\d+(?:\.\d+)?)\s*[%％]?\s*(?<name>[^\d%％,/·+;&]+)[,/·+;&\s]*/y:/(?<name>[^\d%％,/·+;&]+?)[\s:-]*(?<percent>\d+(?:\.\d+)?)\s*[%％]?[,/·+;&\s]*/y;
 const found=[];
 while(order.lastIndex<text.length){const match=order.exec(text);if(!match)return [];found.push({name:match.groups.name.trim(),percent:match.groups.percent});}
 return Math.abs(found.reduce((sum,f)=>sum+Number(f.percent),0)-100)<=1.001?found:[];
};
const yarnFibers=yarn=>(yarn.fibers??parseFibers(yarn.fiber)).filter(f=>trimmed(f.name)||trimmed(f.percent));
// 옮기지 못한 예전 글은 새로 적을 때까지 그대로 보여 준다.
const oldFiber=yarn=>yarnFibers(yarn).length||parseFibers(yarn.fiber).length?"":trimmed(yarn.fiber);

// 실 소요량은 선택 입력이다. 없던 때 저장한 기록도 빈 칸으로 열리게 채운다.
// 통화를 고르기 전에 저장한 가격은 원화로 적은 값이다.
export const withUsage=record=>({...record,currency:record.currency??"KRW",
 usage:{measured:false,stitches:"",rows:"",width:"",height:"",unwashed:"",washed:"",...record.usage},
 yarns:record.yarns.map(y=>({labelGrams:"",labelMeters:"",price:"",...y,fibers:yarnFibers(y).length?yarnFibers(y):[{name:"",percent:""}],usage:{before:"",after:"",...y.usage}})),plans:record.plans??[]});
// 화면에 보이는 숫자는 앱 언어의 소수점과 자릿수 표기를 따른다.
const count=n=>n.toLocaleString(getLocale());
const decimal=(n,digits)=>Number(n.toFixed(digits)).toLocaleString(getLocale(),{minimumFractionDigits:digits,maximumFractionDigits:digits,useGrouping:false});
const typed=v=>getLocale()!=="ko"&&amount(v)!==null?Number(v).toLocaleString(getLocale(),{maximumFractionDigits:3,useGrouping:false}):trimmed(v);
const amount=v=>{const text=trimmed(v),n=Number(text);return text&&Number.isFinite(n)&&n>=0?n:null;};
const product=(a,b)=>amount(a)&&amount(b)?amount(a)*amount(b):null;
// 지관 무게는 작업 전후에 똑같이 들어 있어 차이를 구하면 사라진다. 그래서 실만 재든 지관째 재든 계산이 같다.
const usedWeight=({before,after}={})=>{const a=amount(before),b=amount(after);return a&&b!==null&&b<a?a-b:null;};
export const usageError=record=>{
 const i=record.yarns.findIndex(({usage={}})=>amount(usage.after)!==null&&amount(usage.before)!==null&&amount(usage.after)>amount(usage.before));
 return i<0?"":say("실 {number}의 작업 후 무게가 작업 전 무게보다 큽니다.",{number:i+1});
};
const DRY="세탁 후 완전 건조";
const dryMeasurement=(measurements=[])=>measurements.filter(m=>m.stage===DRY).at(-1);
// 게이지는 완전히 말린 최근 측정을 쓰고, 없으면 최근 측정을 쓰되 화면과 프롬프트에 상태를 밝힌다.
const isDry=m=>m?.stage===DRY||m?.stage==="블로킹 후 완전 건조";
const gaugeMeasurement=(measurements=[])=>measurements.filter(isDry).at(-1)??measurements.at(-1);
// 측정 기록을 그대로 쓰기로 하면 값을 복사하지 않고 세탁 후 건조한 최근 측정을 따라간다. 그 기록이 없으면 다른 상태로 대신하지 않는다. 직접 적은 값은 남아 있어 체크를 풀면 돌아온다.
export const swatchSize=({usage={},measurements=[]})=>{
 const {stitches="",rows="",width="",height=""}=(usage.measured?dryMeasurement(measurements):usage)??{};
 return {stitches,rows,width,height};
};
// 게이지 측정 구간이 아니라 스와치 전체의 크기와 코·단수로 환산한다. 모르는 값은 0이 아니라 null이다.
export function yarnUsage(record){
 const usage=record.usage??{},size=swatchSize(record),area=product(size.width,size.height),m=gaugeMeasurement(record.measurements);
 // 전체 코수·단수를 모르면 전체 크기에 게이지를 곱해 구한다.
 const cells=product(size.stitches,size.rows)??(area&&m&&product(m.stitches,m.rows)&&product(m.width,m.height)?area*product(m.stitches,m.rows)/product(m.width,m.height):null);
 const convert=used=>({used,per100:used!==null&&area?used/area*100:null,per1000:used!==null&&cells?used/cells*1000:null});
 const used=record.yarns.map(y=>usedWeight(y.usage));
 const total=used.includes(null)?null:used.reduce((sum,n)=>sum+n,0);
 const swatch=amount(usage.washed)||amount(usage.unwashed)||null;
 return {yarns:used.map(n=>({...convert(n),share:total?n/total*100:null})),total:convert(total),area,cells,swatch,difference:swatch&&total!==null?swatch-total:null};
}

// 실 라벨의 무게와 길이(예: 50g에 110m)로 무게를 길이로 바꾼다. 둘 중 하나라도 없으면 null이다.
export const yarnLength=(yarn,grams)=>product(yarn.labelGrams,yarn.labelMeters)&&grams!==null?grams*yarn.labelMeters/yarn.labelGrams:null;

// 가격은 라벨 무게(한 볼 또는 한 콘)의 값이다. 가격이나 라벨 무게를 모르면 0원이 아니라 null이다.
export const yarnCost=(yarn,grams)=>amount(yarn.price)!==null&&amount(yarn.labelGrams)&&grams!==null?grams*yarn.price/yarn.labelGrams:null;

// 언어로 통화를 짐작해 첫 값만 정하고, 사용자가 바꿀 수 있게 한다. 환율로 바꾸지는 않는다.
export const currencies=["KRW","USD","EUR","GBP","JPY","DKK","NOK","SEK","CHF","CAD","AUD"];
export const localeCurrency=locale=>({ko:"KRW",ja:"JPY",de:"EUR",fi:"EUR",da:"DKK",nb:"NOK"})[locale]??"USD";
export const money=(value,currency="KRW",locale="ko")=>currency==="KRW"&&locale==="ko"?Math.round(value).toLocaleString("ko-KR")+"원":new Intl.NumberFormat(locale,{style:"currency",currency}).format(value);

// 옆선처럼 단을 따라 코를 주울 때의 비율. 보고서 게이지와 같은 계산을 쓴다.
export const pickUpText=(stitches,rows)=>{const ratio=pickUpRatio(stitches,rows);if(!ratio)return "";const value=say("{rows}단마다 {stitches}코",ratio);return ratio.approximate?say("약 {value}",{value}):value;};

// 여러 실의 혼용률은 편물에 들어간 무게로 가중한다. 실제 사용량이 모두 있으면 그 값을, 없으면 같은 길이로 함께 뜬 무게(합수 × g/m)를 쓴다.
export function fiberBlend(record){
 const fibers=record.yarns.map(yarnFibers);
 if(!fibers.some(list=>list.length))return null;
 for(const [i,list] of fibers.entries()){
  if(!list.length)return {missing:say("실 {number}의 섬유 혼용률을 입력하면 계산합니다.",{number:i+1})};
  if(list.some(f=>!trimmed(f.name)||!amount(f.percent)))return {missing:say("실 {number}의 섬유 이름과 비율을 모두 입력하면 계산합니다.",{number:i+1})};
  const sum=list.reduce((n,f)=>n+amount(f.percent),0);
  // 33·33·33처럼 라벨에서 반올림한 1% 차이는 받아들인다.
  if(Math.abs(sum-100)>1.001)return {missing:say("실 {number}의 섬유 혼용률 합이 {sum}%입니다. 100%가 되게 적어 주세요.",{number:i+1,sum:count(Number(sum.toFixed(1)))})};
 }
 const used=record.yarns.map(y=>usedWeight(y.usage)),label=record.yarns.map(y=>product(y.labelGrams,y.labelMeters)?(amount(y.strands)||1)*y.labelGrams/y.labelMeters:null);
 const single=fibers.length===1,weights=single?[1]:!used.includes(null)?used:!label.includes(null)?label:null;
 if(!weights)return {missing:say("실마다 라벨의 무게와 길이를 적거나, 실 소요량에 작업 전후 무게를 적으면 계산합니다.")};
 const total=weights.reduce((n,w)=>n+w,0),parts=new Map();
 fibers.forEach((list,i)=>{
  const sum=list.reduce((n,f)=>n+amount(f.percent),0);
  for(const f of list){const name=trimmed(f.name);parts.set(name,(parts.get(name)??0)+weights[i]/total*amount(f.percent)/sum*100);}
 });
 return {parts:[...parts].map(([name,percent])=>({name,percent})).sort((a,b)=>b.percent-a.percent),basis:single?"":weights===used?say("실제 사용한 무게로 계산했습니다."):say("실을 함께 잡고 떴다고 보고, 라벨의 무게와 길이로 계산했습니다.")};
}

// 살 때 쓰는 값이라 필요한 무게는 1g 단위로 올린다. 앞의 toFixed는 부동소수점 오차가 1g을 더하지 않게 한다.
export function yarnPlan(record,plan){
 const stitches=amount(plan.stitches),extra=1+(amount(plan.margin)??0)/100;
 return yarnUsage(record).yarns.map(({per1000},i)=>{
  const need=stitches&&per1000!==null?Math.ceil(Number((per1000*stitches/1000*extra).toFixed(1))):null,have=amount(plan.have?.[i]);
  return {name:trimmed(record.yarns[i].name),need,have,short:need!==null&&have!==null?Math.max(0,Number((need-have).toFixed(1))):null};
 });
}

// 도안은 니트피크 밖의 AI에 올린다. 아는 값은 채우고 모르는 값은 "모름"으로 적어, AI가 짐작하지 않고 되묻게 한다.
// 함께 잡고 뜬 실은 가닥마다 같은 길이를 쓰고, 말린 스와치는 쓴 실보다 무거울 수 없다. 어긋나면 무게를 잘못 잰 것이다.
// 뜨개실은 보통 1g에 1~20m다. 0을 하나 더 적거나 무게와 길이를 바꿔 적은 라벨은 이 범위를 크게 벗어난다.
export const labelDoubt=yarn=>{const length=yarnLength(yarn,1);return length!==null&&(length>50||length<=.1)?length:null;};
// 작업 전후를 1g 단위로 재면 차이는 최대 1g씩 많거나 적을 수 있다. 쓴 실이 20g을 넘으면 5%보다 작아 알리지 않는다.
export const roughWeights=record=>record.yarns.flatMap(({usage={}},i)=>{
 const used=usedWeight(usage);
 return used!==null&&used<=20&&[usage.before,usage.after].every(v=>/^\d+$/.test(trimmed(v)))?[{index:i,low:used-1,high:used+1}]:[];
});
export function weighingDoubts(record){
 const used=record.yarns.map(y=>usedWeight(y.usage)),swatch=amount(record.usage?.washed)||amount(record.usage?.unwashed)||0;
 const lengths=record.mode==="합사"&&record.yarns.length>1?record.yarns.map((y,i)=>yarnLength(y,used[i])/(Number(y.strands)||1)):[];
 const total=used.includes(null)?null:used.reduce((sum,n)=>sum+n,0);
 return {lengths:lengths.length&&lengths.every(n=>n>0)&&Math.min(...lengths)<Math.max(...lengths)*.8?lengths:null,heavier:total!==null&&swatch>total*1.1?{swatch,total}:null};
}
const COLORWORK=/배색|colou?r ?work|fair ?isle|intarsia|stranded|配色|編み込み|farbmuster|mehrfarbig|norweger|farvestrik|flerfarve|fargestrikk|flerfarge|värineule|kirjoneule/i;
export function yarnPrompt(record,{size="",change="",stitch="",margin="10",have=[],locale="ko"}={}){
 const known=(n,unit)=>amount(n)?trimmed(n)+unit:"모름",swatch=swatchSize(record),m=gaugeMeasurement(record.measurements),held=record.mode==="합사";
 const per10=(count,length)=>amount(count)&&amount(length)?Number((count/length*10).toFixed(1)):"";
 const doubts=weighingDoubts(record),rough=roughWeights(record).map(({index,low,high})=>({number:index+1,low,high}));
 if(promptLanguages.includes(locale)){
  const value=n=>amount(n)?trimmed(n):null;
  return localizedPrompt(locale,{size:trimmed(size),change:trimmed(change),stitch:trimmed(stitch),
   stitches:value(swatch.stitches),rows:value(swatch.rows),width:value(swatch.width),height:value(swatch.height),partial:Boolean(record.usage?.measured),
   stage:!m||m.stage==="미지정"?null:m.stage==="사용자 지정"?trimmed(m.custom)||null:m.stage,
   gaugeStitches:value(per10(m?.stitches,m?.width)),gaugeRows:value(per10(m?.rows,m?.height)),
   yarns:record.yarns.map((y,i)=>{
    const used=usedWeight(y.usage),stock=amount(have[i]);
    return {number:i+1,name:trimmed(y.name),used:used===null?null:value(Number(used.toFixed(3))),plies:used!==null&&held&&Number(y.strands)>1?y.strands:null,label:product(y.labelGrams,y.labelMeters)?`${y.labelGrams} g / ${y.labelMeters} m`:null,have:stock===null?null:String(stock)};
   }),
   colorwork:COLORWORK.test(stitch),heavier:doubts.heavier&&{swatch:Number(doubts.heavier.swatch.toFixed(1)),total:Number(doubts.heavier.total.toFixed(1))},rough,margin:amount(margin)??0});
 }
 const yarnLines=record.yarns.map((y,i)=>{
  const used=usedWeight(y.usage),stock=amount(have[i]);
  return `- 실 ${i+1}${trimmed(y.name)?` (${trimmed(y.name)})`:""}: 스와치에 쓴 무게 ${known(used===null?"":Number(used.toFixed(3)),"g")}${used!==null&&held&&Number(y.strands)>1?`(${y.strands}합 전부)`:""}, 라벨 ${product(y.labelGrams,y.labelMeters)?`${y.labelGrams}g ${y.labelMeters}m`:"모름"}, 가지고 있는 양 ${stock===null?"모름":stock+"g"}`;
 });
 return `첨부한 뜨개 도안을 내가 고른 사이즈로 뜰 때 실이 몇 g, 몇 m 필요한지 계산해 줘.

[내 정보]
- 뜰 사이즈: ${trimmed(size)||"(여기에 적기)"}
- 바꿔 뜰 부분(기장, 소매 길이 등): ${trimmed(change)||"없음"}
- 내 스와치 무늬: ${trimmed(stitch)||"모름"}
- 내 스와치 전체: ${known(swatch.stitches,"코")} × ${known(swatch.rows,"단")}, 가로 ${known(swatch.width,"cm")} × 세로 ${known(swatch.height,"cm")}${record.usage?.measured?" (측정 기록에서 가져온 값이라 스와치의 일부일 수 있음)":""}
- 내 게이지(10×10cm, ${!m||m.stage==="미지정"?"측정 상태 모름":m.stage==="사용자 지정"?trimmed(m.custom)||m.stage:m.stage}): ${known(per10(m?.stitches,m?.width),"코")} × ${known(per10(m?.rows,m?.height),"단")}
${yarnLines.join("\n")}${record.yarns.length>1?COLORWORK.test(stitch)?"\n- 배색이야. 위의 실을 코마다 바꿔 가며 떴어.":"\n- 합사야. 위의 실을 모두 함께 잡고 한 코로 떴어. 배색이 아니야.":""}${doubts.heavier?`\n- 완성 스와치 무게는 ${Number(doubts.heavier.swatch.toFixed(1))}g인데 쓴 실은 모두 ${Number(doubts.heavier.total.toFixed(1))}g이야. 무게를 잘못 쟀을 수 있어.`:""}${rough.length?`\n- 실 무게는 1g 단위로 잰 값일 수 있어. 그러면 스와치에 실제로 쓴 양은 ${rough.map(y=>`실 ${y.number} ${y.low}~${y.high}g`).join(", ")} 사이야. ‘확인할 점’ 첫 줄에, 이 오차 때문에 필요한 무게가 실마다 몇 g에서 몇 g까지 달라질 수 있는지 적어 줘. 합사는 스와치에 쓴 무게가 가장 큰 실의 오차로 계산해. 0.1g 단위로 다시 재면 정확해진다는 말도 붙여 줘.`:""}
- 여유분: ${amount(margin)??0}%

[시작하기 전에]
- 도안에서 내 사이즈를 찾아, 여러 숫자 중 몇 번째 숫자를 읽을지 먼저 확인해.
- 사이즈, 게이지, 스와치에 쓴 실 무게가 비었거나 도안에서 안 보이는 부분이 있으면, 계산하지 말고 무엇이 필요한지 물어봐 줘. 짐작해서 채우지 마.
- 라벨이 "모름"인 실이 있어도 멈추지 마. 실 이름으로 제조사나 판매처에 적힌 한 볼의 무게와 길이를 검색해서 써. 실제로 찾은 값만 쓰고, 이름이 비슷한 다른 실의 값을 쓰거나 짐작하지 마.
- 내가 적은 라벨이든 검색한 라벨이든, 길이 ÷ 무게를 먼저 확인해. 뜨개실은 보통 1g에 1~20m야. 1g에 50m가 넘거나 0.1m 이하면 라벨 값이 틀린 거야. 그 값으로 계산하지 말고, 라벨의 무게와 길이를 다시 확인해 달라고 해.
- 스와치의 코수와 단수만 모르면 묻지 말고, 스와치 가로·세로와 내 게이지로 구해 줘. 가로·세로도 모르면 물어봐 줘.
- 스와치 크기가 일부일 수 있다고 적혀 있으면, 스와치 전체를 잰 값인지 먼저 물어봐 줘. 일부만 잰 크기로 계산하면 실이 너무 많게 나와.
- 사이즈를 치수로 적었는데 몸 둘레인지 완성 둘레인지 분명하지 않으면 물어봐 줘.
- 내 게이지를 잰 상태가 도안 게이지의 상태(세탁·블로킹 후 등)와 다르면, 완성 크기가 달라질 수 있다고 ‘확인할 점’에 알려 줘.
- 스와치 무늬가 도안의 주된 무늬와 다르면 코마다 드는 실이 달라. 결과가 틀릴 수 있다고 ‘확인할 점’에 알려 줘. 무늬가 "모름"이면 대바늘 도안은 메리야스뜨기, 코바늘 도안은 짧은뜨기로 봐 줘.

[계산 방법]
1. 뜨는 부분을 모두 나눠 줘. 예: 뒤판, 앞판, 소매 2장, 고무단, 목둘레, 단추단, 주머니. 똑같이 2장 뜨는 부분은 2배로 계산해.
2. 각 부분을 코수가 달라지는 구간으로 나눠, 구간마다 "평균 코수 × 단수 = 코 수"를 구해 줘.
   - 코 늘림·줄임이 고르게 이어지면 평균 코수는 (시작 코수 + 끝 코수) ÷ 2로 계산해.
   - 원통뜨기는 한 바퀴를 1단으로 세고, 되돌아뜨기는 실제로 뜬 코만 세.
   - "○cm까지 뜬다"처럼 길이로 적힌 곳은 내 단수 게이지로 단수를 구해. 길이 ÷ 10 × 10cm당 단수.
   - 한 코를 여러 번 뜨는 무늬나 배색이 있으면 그만큼 코 수에 더해 줘.
3. 모든 구간을 더해 전체 예상 코 수를 구해 줘.
4. 실마다 필요한 무게를 계산해 줘.
   - 1,000코당 무게 = 스와치에 쓴 실 무게 ÷ (스와치 코수 × 단수) × 1,000
   - 필요한 무게 = 1,000코당 무게 × 전체 코 수 ÷ 1,000 × (1 + 여유분 ÷ 100), 1g 단위로 올림
   - 합사는 모든 실이 모든 코에 들어가. 실마다 전체 코 수로 따로 계산하고, 합수를 다시 곱하지 마.
   - 합사는 모든 가닥이 거의 같은 길이로 들어가. 스와치에 쓴 무게를 길이로 바꿔 합수로 나눈 값이 실끼리 20% 넘게 다르면 저울 오차야. 스와치에 쓴 무게(g)가 가장 큰 실이 오차가 가장 작으니, 그 실의 길이에 다른 실을 맞춰 필요한 무게를 다시 구하고 그 값만 답해. 3배 넘게 다르면 저울 오차가 아니라 라벨이나 무게가 틀린 거야. 계산하지 말고, 어느 값이 이상한지 알려 주고 물어봐 줘.
   - 배색은 색마다 계산해. 스와치에서 그 색으로 뜬 코 수로 나눈 1,000코당 무게에, 도안에서 그 색으로 뜨는 코 수를 곱해. 스와치의 색별 코 수를 모르면 물어봐 줘.
   - 실마다 필요한 길이(m)도 꼭 구해 줘. 필요한 무게 × 라벨 길이 ÷ 라벨 무게, 1m 단위로 올림.
   - 라벨을 검색해도 못 찾은 실이 합사라면, 길이를 아는 다른 실의 한 가닥 길이에 이 실의 합수를 곱해 줘. 합수가 안 적혀 있으면 1가닥이야.
   - 그래도 길이를 구할 수 없으면 길이 칸에 "라벨 필요"라고 적어.
5. 덧셈과 곱셈은 코드 실행 기능이 있으면 그걸로, 없으면 한 번 더 계산해서 확인해 줘.

[검토]
- 도안에 내 사이즈의 실 소요량이 적혀 있으면 여유분을 더하기 전의 내 결과와 비교해. 양쪽 길이(m)를 알 수 있으면 길이로, 아니면 무게로 비교해. 합사는 양쪽 모두 한 가닥 길이로 비교해.
- 도안 소요량의 2배가 넘거나 절반이 안 되면 필요한 실을 답하지 마. 사이즈, 스와치 크기, 실 무게, 라벨 중 어느 값이 이상한지 찾아서 물어봐 줘.
- 도안 코수대로 내 게이지로 떴을 때의 완성 크기를 구해. 가로는 코수 ÷ 10cm당 코수 × 10이야. 세로는 cm로 뜨는 곳은 도안 그대로, 단수로 뜨는 곳은 단수 ÷ 10cm당 단수 × 10이야.

[답하는 형식]
계산과 검토는 끝까지 하되, 과정은 쓰지 말고 아래 네 가지만 짧게 답해 줘. 인사말, 다른 표, 덧붙이는 설명은 빼 줘.
1. 필요한 실: 표 하나. 실 | 필요한 무게(g) | 필요한 길이(m). 가지고 있는 양을 적은 실이 있을 때만 "부족한 무게(g)" 칸을 더해. 실마다 숫자는 하나만 적고, 길이 칸은 비워 두지 마. 라벨을 검색한 실은 표 아래에 "검색한 라벨: 실 이름, 무게 g, 길이 m, 찾은 곳"을 한 줄로 적어. "라벨 필요"인 실은 라벨에 적힌 무게와 길이를 알려 달라고 한 줄로 적어.
2. 게이지북에 적을 값: 예상 작업 코수 (  )코, 여유분 (  )%
3. 내 게이지로 뜬 완성 크기: 표 하나. 부위 | 도안 | 내 게이지. 부위는 가슴둘레, 전체 기장, 소매 길이(옷이 아니면 가로, 세로). 표 아래에 도안보다 얼마나 크거나 작은지 한 줄로 쉽게 풀어 써. 가로가 5% 넘게 다르면, 같은 도안에서 내가 원하는 크기에 가장 가까운 사이즈와 그 사이즈를 내 게이지로 뜬 가슴둘레도 알려 줘.
4. 확인할 점: 결과가 크게 달라질 수 있는 것만 가장 중요한 순서로 3개까지, 한 줄에 하나씩. 도안 소요량과 20% 넘게 다르면 꼭 넣어 줘. 없으면 "없음"
맨 끝에 "계산표가 필요하면 말해 주세요."라고만 적고, 내가 달라고 하면 부분 | 평균 코수 | 단수 | 장 수 | 코 수 | 도안에서 본 위치로 보여 줘.
한국어로 쉽게 써 줘.`;
}

const openGaugebook=()=>new Promise((resolve,reject)=>{
 const request=indexedDB.open("knitpeek-gaugebook",1);
 request.onupgradeneeded=()=>request.result.createObjectStore("swatches",{keyPath:"id"});
 request.onsuccess=()=>resolve(request.result);
 request.onerror=()=>reject(Error(say("이 브라우저에서 게이지 기록을 열 수 없습니다.")));
});
// 프로젝트 화면에서 쓴다. 기록마다 사진이 들어 있어 한꺼번에 읽지 않고 하나씩 지나간다.
export async function listProjectPlans(project){
 const db=await openGaugebook();
 try{
  return await new Promise((resolve,reject)=>{
   const found=[],request=db.transaction("swatches").objectStore("swatches").openCursor();
   request.onerror=()=>reject(request.error);
   request.onsuccess=()=>{
    const cursor=request.result;
    if(!cursor){resolve(found);return;}
    const record=cursor.value,plan=record.plans?.find(x=>x.project===project);
    if(plan)found.push({recordId:record.id,swatch:record.name,stitches:amount(plan.stitches),yarns:yarnPlan(record,plan)});
    cursor.continue();
   };
  });
 }finally{db.close();}
}

export function mountGaugebook(root, listProjects) {
  const $ = selector=>root.querySelector(selector);
  const events = new AbortController();
  const {signal} = events;
  let ready=false, listView=false;
  const main=$("#main"), modal=$("#modal"), box=$("#dialogBody");
  let records=[],projects=null,planId=null,draft=null,selected=[],picking=false,filtersOpen=false,busy=false;
  let filters={q:"",needle:"",mode:"",stage:"",sort:"new"};
  const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const id=()=>Array.from(crypto.getRandomValues(new Uint32Array(3)),n=>n.toString(36)).join("");
  const today=()=>new Date(Date.now()-new Date().getTimezoneOffset()*60000).toISOString().slice(0,10);
  const yarn=()=>({name:"",maker:"",color:"",strands:1});
  const measure=()=>({id:id(),stage:say("미지정"),custom:"",date:today(),width:"",height:"",stitches:"",rows:"",same:false});
  const fresh=()=>withUsage({name:"",note:"",currency:localeCurrency(getLocale()),mode:"단사",yarns:[yarn()],needle:{size:"",type:"",brand:"",material:""},measurements:[measure()],photos:[]});
   const stages=["미지정","세탁 전","세탁 후 완전 건조","블로킹 후 완전 건조","사용자 지정"];
  const stateName=m=>m.stage==="사용자 지정"&&m.custom||say(m.stage);
  const latest=r=>r.measurements[r.measurements.length-1];
  const yarns=r=>r.yarns.map(y=>[y.name,r.mode==="합사"?say("{count}합",{count:y.strands}):""].filter(Boolean).join(" ")).filter(Boolean).join(" + ")||say("실 미입력");
  const needle=r=>needleSize(r.needle.size)||say("미지정");
  function gauge(m){
   const [w,h,s,r]=[m.width,m.height,m.stitches,m.rows].map(Number);
   if(![w,h,s,r].every(x=>Number.isFinite(x)&&x>0)||!Number.isInteger(s*2)||!Number.isInteger(r*2))return null;
   return {s:s/w*10,r:r/h*10,w:w/s,h:h/r,ratio:(s/w)/(r/h)};
  }
  const pair=m=>{const g=gauge(m);return g?say("{stitches}코 · {rows}단",{stitches:decimal(g.s,1),rows:decimal(g.r,1)}):"";};
  const src=p=>p.data;
  const cover=r=>r.photos.length?`<img class="cover" src="${esc(src(r.photos[0]))}" alt="${esc(say("{name} 대표 사진",{name:r.name}))}">`:`<div class="placeholder">${say("등록된 사진 없음")}</div>`;
  // 저장하는 값은 언어와 상관없이 그대로 두고 보이는 이름만 번역한다.
  const opts=(arr,value,label=v=>v||say("미지정"))=>arr.map(v=>`<option value="${esc(v)}" ${String(v)===String(value)?"selected":""}>${esc(label(v))}</option>`).join("");
  const btn=(action,label,cls="")=>`<button type="button" data-act="${esc(action)}" class="${cls||"secondary-button"}">${esc(label)}</button>`;
  let toastTimer;
  function toast(msg){$("#toast").textContent=msg;clearTimeout(toastTimer);toastTimer=setTimeout(()=>$("#toast").textContent="",3500);}
  const database=openGaugebook();
  async function transact(mode,operation){
   const db=await database;
   return new Promise((resolve,reject)=>{
    const transaction=db.transaction("swatches",mode);
    const request=operation(transaction.objectStore("swatches"),transaction);
    transaction.oncomplete=()=>resolve(request.result);
    transaction.onabort=()=>reject(Error(say("기록을 저장할 수 없습니다. 저장 공간을 확인하거나 화면을 새로고침해 주세요.")));
   });
  }
  async function saveRecord(draft){
   const record={...draft,id:draft.id||id(),created:draft.created||new Date().toISOString(),version:(draft.version||0)+1};
   await transact("readwrite",(store,transaction)=>{
    if(!draft.id)return store.add(record);
    const current=store.get(record.id);
    current.onsuccess=()=>{
     if(current.result?.version!==draft.version)transaction.abort();
     else store.put(record);
    };
    return current;
   });
   return record;
  }
  function show(html){box.innerHTML=html;if(!modal.open)modal.showModal();}
  const emptyFilters=()=>!Object.entries(filters).some(([k,v])=>k!=="sort"&&v);
  function filterSelect(key,title,values,label){return `<label class="field">${title}<select data-filter="${key}"><option value="">${say("전체")}</option>${opts(values,filters[key],label)}</select></label>`;}
  function library(){
   main.innerHTML=`<div class="welcome-row"><div><p class="eyebrow">${say("스와치 기록")}</p><h1>${say("게이지북")}</h1><p class="welcome-copy">${say("사진과 측정 기록은 이 브라우저에 저장됩니다.")}</p></div><div class="document-count">${records.length}<span>${say("개 스와치",{count:records.length})}</span></div></div>
   <div class="collection-search-row"><label class="search-box report-search"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m16 16 4 4"/></svg><input data-filter="q" type="search" aria-label="${say("스와치명 또는 실 이름 검색")}" placeholder="${say("스와치명 또는 실 이름 검색")}" value="${esc(filters.q)}"></label></div>
   <div class="toolbar reports-toolbar gauge-toolbar">${btn("filters",filtersOpen?say("필터 닫기"):say("필터"),"secondary-button")}<label class="sort-select"><select data-filter="sort" aria-label="${say("정렬")}">${[["new",say("최신 등록순")],["name",say("이름순")],["gauge",say("코 게이지순")]].map(([v,t])=>`<option value="${v}" ${filters.sort===v?"selected":""}>${t}</option>`).join("")}</select></label><div class="view-toggle" role="group" aria-label="${say("보기 방식")}"><button type="button" data-act="grid" aria-label="${say("표지 보기")}" aria-pressed="${!listView}" class="${listView?"":"active"}"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M12 3v18M3 12h18"/></svg></button><button type="button" data-act="list" aria-label="${say("목록 보기")}" aria-pressed="${listView}" class="${listView?"active":""}"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/></svg></button></div>
   <div class="gauge-toolbar-actions">${btn("pick",picking?say("선택 취소"):say("스와치 비교"),"secondary-button")}<a class="primary-button" href="#/gaugebook/new">${say("＋ 새 게이지 등록")}</a></div></div>
   ${filtersOpen?`<div class="filterbox fields">${filterSelect("needle",say("바늘 크기"),[...new Set(records.map(r=>needleSize(r.needle.size)).filter(Boolean))].sort((a,b)=>a.localeCompare(b,getLocale(),{numeric:true})))}${filterSelect("mode",say("실 구성"),["단사","합사"],say)}${filterSelect("stage",say("측정 상태"),stages,say)}${btn("reset",say("필터 초기화"))}</div>`:""}<div id="cards"></div>`;
   cards();
  }
  function cards(){
   let list=records.filter(r=>(r.name+" "+yarns(r)).toLowerCase().includes(filters.q.trim().toLowerCase())&&(!filters.needle||needleSize(r.needle.size)===filters.needle)&&(!filters.mode||r.mode===filters.mode)&&(!filters.stage||latest(r).stage===filters.stage));
   if(filters.sort==="name")list.sort((a,b)=>a.name.localeCompare(b.name,getLocale()));
   if(filters.sort==="gauge")list.sort((a,b)=>gauge(latest(a)).s-gauge(latest(b)).s);
   $("#cards").innerHTML=(picking?`<div class="actions pick-bar"><span>${say("비교할 스와치 2~4개 선택")}</span><button type="button" data-act="compare" class="primary-button" ${selected.length<2?"disabled":""}>${say("{count}개 비교하기",{count:selected.length})}</button></div>`:"")+(list.length?`<div class="${listView?"document-list":"document-grid"}">${list.map(r=>`<article class="card ${picking?"picking":""} ${selected.includes(r.id)?"picked":""}"><a class="document-card report-document-card ${listView?"list-card":""}" href="#/gaugebook/record/${r.id}"><span class="cover-button report-cover">${cover(r)}</span><span class="document-info"><strong class="card-title">${esc(r.name)}</strong><span class="document-meta">${esc(yarns(r))} · ${esc(needle(r))}</span><strong class="card-gauge">${say("{gauge} / 10cm",{gauge:pair(latest(r))})}</strong><small class="card-state">${esc(stateName(latest(r)))} · ${new Date(r.created).toLocaleDateString(getLocale())}</small></span></a>${picking?btn("select:"+r.id,selected.includes(r.id)?say("선택 해제"):say("선택"),"secondary-button pick"):""}</article>`).join("")}</div>`:`<div class="empty-state"><h2>${emptyFilters()?say("첫 스와치를 기록해 보세요"):say("검색 결과가 없습니다")}</h2><p>${emptyFilters()?say("측정한 코수와 단수를 입력하면 10cm 게이지를 바로 확인할 수 있어요."):say("검색어나 필터를 변경해 보세요.")}</p>${emptyFilters()?`<a class="primary-button" href="#/gaugebook/new">${say("게이지 등록")}</a>`:btn("reset",say("검색·필터 초기화"))}</div>`);
  }
  const head=title=>`<div class="pageHead"><a class="back" href="#/gaugebook/">← ${say("게이지북")}</a><h1>${esc(title)}</h1></div>`;
  const yarnTitle=(y,i)=>`${say("실 {number}",{number:i+1})}${trimmed(y.name)?" · "+trimmed(y.name):""}`;
  const read=(obj,path)=>path.split(".").reduce((o,k)=>o[k],obj);
  function input(path,title,{type="text",required=false,extra=""}={}){
   return `<label class="field">${title}<input data-path="${path}" type="${type}" value="${esc(read(draft,path))}" ${required?"required":""} ${extra}></label>`;
  }
  function select(path,title,values,label){return `<label class="field">${title}<select data-path="${path}">${opts(values,read(draft,path),label)}</select></label>`;}
  function check(path,title){return `<label class="check"><input type="checkbox" data-path="${path}" ${read(draft,path)?"checked":""}> ${title}</label>`;}
  const number=(path,title,step="any",required=false,extra="")=>input(path,title,{type:"number",required,extra:`inputmode="decimal" min="${step==="1"?"1":step==="0.5"?"0.5":"0"}" step="${step}" ${extra}`});
  function result(m){
   const g=gauge(m);
   return g?`<small>${say("10cm × 10cm 게이지")}</small><br><strong>${pair(m)}</strong><details><summary>${say("세부 수치")}</summary>${say("1코 너비 {width}cm · 1단 높이 {height}cm",{width:decimal(g.w,3),height:decimal(g.h,3)})}<br>${say("코·단 비율 {ratio} : 1",{ratio:decimal(g.ratio,3)})}<br>${say("옆선 코 줍기 비율 {ratio}",{ratio:pickUpText(g.s,g.r)})}</details>`:say("가로·세로 길이와 코·단수를 입력해 주세요.");
  }
  // 같은 구간을 다시 쟀으면 코와 단은 그대로이므로 첫 측정의 값을 따라간다.
  const typedCounts=new Map();
  const followFirst=()=>draft.measurements.forEach((m,i)=>{if(i&&m.same)Object.assign(m,{stitches:draft.measurements[0].stitches,rows:draft.measurements[0].rows});});
  function measurement(m,i){
   const p=`measurements.${i}`,follow=i&&m.same?"readonly":"";
   return `<section class="panel measurement" id="measurement-${i}"><h2>${say("측정 기록 {number}",{number:i+1})}</h2><p class="muted">${say("편물 중앙의 같은 구간에서 길이와 코·단수를 측정하세요.")}</p><div class="fields">${select(p+".stage",say("측정 상태"),stages,say)}${input(p+".date",say("측정일"),{type:"date",required:true})}${m.stage==="사용자 지정"?input(p+".custom",say("사용자 지정 상태"),{required:true}):""}${number(p+".width",say("가로 길이 (cm)"),"any",true)}${number(p+".height",say("세로 길이 (cm)"),"any",true)}${number(p+".stitches",say("측정 코수 (코)"),"0.5",true,follow)}${number(p+".rows",say("측정 단수 (단)"),"0.5",true,follow)}</div><div class="actions">${i?check(p+".same",say("첫 측정과 동일한 구간")):""}</div><div class="result" id="result-${i}">${result(m)}</div></section>`;
  }
  const grams=(n,digits)=>n===null?"—":say("{n}g",{n:decimal(n,digits)});
  const meters=(y,n)=>{const length=yarnLength(y,n);return length===null?"":`<small>${say("{n}m",{n:count(Math.round(length))})}</small>`;};
  // 그럴듯하지만 틀릴 수 있는 조건은 결과가 나오는 모든 화면에서 알린다.
  function labelNote(y){
   const length=labelDoubt(y);
   return length===null?"":`<p class="usage-error">${say("라벨대로면 1g에 {n}m입니다. 뜨개실은 보통 1g에 1~20m이니, 라벨 무게와 길이를 다시 확인해 주세요.",{n:length.toLocaleString(getLocale(),{maximumFractionDigits:2})})}</p>`;
  }
  function usageNotes(r){
   const size=swatchSize(r),m=gaugeMeasurement(r.measurements),rough=roughWeights(r),{lengths,heavier}=weighingDoubts(r),n=v=>count(Number(v.toFixed(1)));
   return r.yarns.map((y,i)=>labelDoubt(y)===null?"":`<p><strong>${esc(yarnTitle(y,i))}</strong></p>${labelNote(y)}`).join("")+
    (rough.length?`<p><strong>${say("1g 단위 저울로 쟀다면 실제로 쓴 양은 {ranges}일 수 있습니다. 필요한 실도 그만큼 많거나 적게 나옵니다. 0.1g 단위로 다시 재면 훨씬 정확해집니다.",{ranges:esc(rough.map(({index,low,high})=>yarnTitle(r.yarns[index],index)+" "+say("{n}g",{n:`${low}~${high}`})).join(", "))})}</strong></p>`:"")+
    (lengths?`<p><strong>${say("함께 뜬 실은 쓴 길이가 같아야 하는데 {lengths}로 다릅니다. 0.1g 단위로 다시 재 보세요.",{lengths:esc(lengths.map((v,i)=>yarnTitle(r.yarns[i],i)+" "+say("{n}m",{n:n(v)})).join(", "))})}</strong></p>`:"")+
    (heavier?`<p><strong>${say("완성 스와치({swatch}g)가 쓴 실({total}g)보다 무겁습니다. 무게를 다시 확인하세요.",{swatch:n(heavier.swatch),total:n(heavier.total)})}</strong></p>`:"")+
    (r.usage?.measured?`<p><strong>${say("측정 기록을 스와치 전체 크기로 보고 계산했습니다. 일부만 쟀다면 너무 많게 나옵니다.")}</strong></p>`:"")+
    (!product(size.stitches,size.rows)&&product(size.width,size.height)&&!isDry(m)?`<p><strong>${m.stage==="미지정"?say("완전히 말린 측정 기록이 없어 상태를 적지 않은 게이지로 계산했습니다. 말린 뒤 재면 달라질 수 있습니다."):say("완전히 말린 측정 기록이 없어 ‘{state}’ 게이지로 계산했습니다. 말린 뒤 재면 달라질 수 있습니다.",{state:esc(stateName(m))})}</strong></p>`:"");
  }
  function usageResult(r){
   const u=yarnUsage(r),error=usageError(r);
   if(error)return `<span class="usage-error">${esc(error)}</span>`;
   if(u.yarns.every(y=>y.used===null))return say("실마다 작업 전후 무게를 입력하면 사용량을 계산합니다. 두 무게가 같으면 계산할 수 없습니다.");
   const row=(title,x,share,y={})=>`<tr><th scope="row">${esc(title)}</th><td>${grams(x.used,1)}${meters(y,x.used)}${share===null?"":`<small>${say("{n}%",{n:decimal(share,1)})}</small>`}</td><td>${grams(x.per100,2)}</td><td>${grams(x.per1000,2)}</td></tr>`;
   const many=r.yarns.length>1;
   const difference=u.difference===null?"":Math.abs(u.difference)<0.05?say("실 사용량과 같습니다."):say(u.difference<0?"실 사용량보다 {n}g 가볍습니다.":"실 사용량보다 {n}g 무겁습니다.",{n:decimal(Math.abs(u.difference),1)});
   return `<table><thead><tr><th scope="col">${say("실")}</th><th scope="col">${say("사용량")}</th><th scope="col">${say("10×10cm당")}</th><th scope="col">${say("1,000코당")}</th></tr></thead><tbody>${r.yarns.map((y,i)=>row(yarnTitle(y,i),u.yarns[i],many?u.yarns[i].share:null,y)).join("")}</tbody>${many?`<tfoot>${row(say("합계"),u.total,null)}</tfoot>`:""}</table>${many&&u.total.used===null?`<p>${say("모든 실의 무게를 입력하면 합계와 비율을 계산합니다.")}</p>`:""}${u.area?"":`<p>${say("전체 가로·세로를 입력하면 빈칸을 계산합니다.")}</p>`}${usageNotes(r)}${u.swatch?`<p>${say("마른 스와치는 {n}g입니다.",{n:decimal(u.swatch,1)})} ${difference}</p>`:""}`;
  }
  const sizeFields=[["stitches","전체 코수 (코)","1"],["rows","전체 단수 (단)","1"],["width","전체 가로 (cm)"],["height","전체 세로 (cm)"]];
  function usageSize(){
   const {measured}=draft.usage,size=swatchSize(draft),n=draft.measurements.indexOf(dryMeasurement(draft.measurements))+1;
   return `<div class="fields">${sizeFields.map(([key,title,step])=>measured?`<label class="field">${say(title)}<input data-size="${key}" value="${esc(size[key])}" readonly></label>`:number("usage."+key,say(title),step)).join("")}</div><p class="muted">${!measured?say("가로와 세로는 완전히 마른 뒤에 재세요. 전체 코수와 단수를 모르면 비워 두세요. 전체 크기와 게이지로 계산합니다."):n?say("세탁 후 완전히 말린 측정 기록 {number}의 값을 씁니다. 스와치의 일부만 쟀다면 체크를 풀고 전체 크기를 적으세요.",{number:n}):say("세탁 후 완전 건조로 표시한 측정 기록이 없습니다. 측정 상태를 바꾸거나, 체크를 풀고 직접 적으세요.")}</p>`;
  }
  function usagePanel(){
   return `<section class="panel usage"><h2>${say("실 소요량")} <small>${say("선택 입력")}</small></h2><p class="muted">${say("게이지를 잰 구간이 아니라 스와치 전체를 기준으로 적으세요.")}</p><h3>${say("스와치 전체 크기")}</h3>${check("usage.measured",say("세탁 후 건조한 측정 기록 그대로 가져오기 (스와치 전체를 쟀을 때만)"))}<div id="usage-size">${usageSize()}</div>${draft.yarns.map((y,i)=>`<h3 id="usage-yarn-${i}">${esc(yarnTitle(y,i))}</h3><div class="fields">${number(`yarns.${i}.usage.before`,say("작업 전 무게 (g)"))}${number(`yarns.${i}.usage.after`,say("작업 후 무게 (g)"))}</div>`).join("")}<p class="muted">${say("콘사는 지관째 재도 됩니다. 작업 전과 후를 똑같이 지관째 재면 지관 무게는 저절로 빠집니다. 여러 볼을 썼거나 같은 실을 여러 합으로 떴으면 무게를 모두 더해 적으세요. 1g 단위 저울은 작은 스와치에서 오차가 크니 0.1g 단위로 재는 것이 좋습니다.")}</p><h3>${say("완전히 마른 스와치 무게")}</h3><div class="fields">${number("usage.unwashed",say("세탁 전 (g)"))}${number("usage.washed",say("세탁 후 (g)"))}</div><div class="result" id="usage-result">${usageResult(draft)}</div></section>`;
  }
  function photoPanel(){
   return `<section class="panel"><h2>${say("편물 사진")} <small>${draft.photos.length}/5</small></h2>${draft.photos.length?`<div class="photoStrip">${draft.photos.map((p,i)=>`<figure><button type="button" class="photo-open" data-act="zoom:${i}"><img src="${esc(src(p))}" alt="${say("사진 {number} 확대",{number:i+1})}"></button><figcaption>${i?"":say("대표")+" · "}${say("측정 {number}",{number:draft.measurements.findIndex(m=>m.id===p.measurement)+1})}</figcaption>${i?btn("cover:"+i,say("대표 지정")):""}${btn("replace:"+i,say("교체"))}${btn("remove:"+i,say("삭제"))}</figure>`).join("")}</div>`:""}<p class="muted">${say("JPG, PNG, WebP · 장당 8MB 이하")}</p>${draft.measurements.length>1?`<label class="field">${say("추가할 사진의 측정 기록")}<select id="photoMeasurement">${draft.measurements.map((m,i)=>`<option value="${m.id}" ${i===draft.measurements.length-1?"selected":""}>${say("측정 {number}",{number:i+1})} · ${esc(stateName(m))}</option>`).join("")}</select></label>`:""}<div class="actions">${draft.photos.length<5?btn("upload",say("사진 추가"))+btn("camera",say("카메라 촬영")):""}</div><input id="file" type="file" accept="image/jpeg,image/png,image/webp" multiple hidden><input id="camera" type="file" accept="image/*" capture="environment" hidden></section>`;
  }
  const percents=list=>list.map(f=>trimmed(f.name)+(trimmed(f.percent)?" "+say("{n}%",{n:count(Number(Number(f.percent).toFixed(1)))}):"")).join(" · ");
  function blendResult(r){
   const blend=fiberBlend(r);
   return blend?`<small>${say("총 섬유 혼용률")}</small><br>${blend.missing?esc(blend.missing):`<strong>${esc(percents(blend.parts))}</strong>${blend.basis?`<br><small>${blend.basis}</small>`:""}`}`:"";
  }
  const price=(r,n)=>money(n,r.currency,getLocale());
  const currencyName=code=>code==="KRW"&&getLocale()==="ko"?"원":code;
  const example=value=>say("예: {value}",{value});
  const priceHint=code=>example(code==="KRW"?"12000":code==="JPY"?"1200":"12.50");
  const labelText=y=>product(y.labelGrams,y.labelMeters)?`${say("{n}g",{n:typed(y.labelGrams)})} ${say("{n}m",{n:typed(y.labelMeters)})}`:"";
  function yarnFields(y,i){
   const p="yarns."+i;
   return `<div class="fields compact">${input(p+".name",say("실 이름"))}${draft.mode==="합사"?number(p+".strands",say("합수"),"1",true):""}${input(p+".maker",say("제조사"))}${input(p+".color",say("컬러명·색상번호"))}</div><div class="fields pair">${number(p+".labelGrams",say("라벨 무게 (g)"),"any",false,`placeholder="${example("50")}"`)}${number(p+".labelMeters",say("라벨 길이 (m)"),"any",false,`placeholder="${example("110")}"`)}${number(p+".price",`<span>${say("가격")} (<span data-currency-name>${currencyName(draft.currency)}</span>)</span>`,"any",false,`placeholder="${priceHint(draft.currency)}"`)}${i?"":select("currency",say("통화"),currencies)}</div><div role="status" id="label-note-${i}">${labelNote(y)}</div><p class="muted">${say("한 볼이나 한 콘의 라벨에 적힌 무게와 길이, 그 가격을 적으세요.")}</p><div class="fibers"><h4>${say("섬유 혼용률")}</h4>${oldFiber(y)?`<p class="muted">${say("이전 기록: {value}",{value:esc(oldFiber(y))})}</p>`:""}${y.fibers.map((f,j)=>`<div class="fiber">${input(`${p}.fibers.${j}.name`,say("섬유 이름"),{extra:`placeholder="${example(say("울"))}"`})}${number(`${p}.fibers.${j}.percent`,say("비율 (%)"),"any",false,`max="100" placeholder="${example("80")}"`)}${y.fibers.length>1?`<button type="button" class="secondary-button danger" data-act="dropFiber:${i}.${j}" aria-label="${say("실 {number} 섬유 {fiber} 삭제",{number:i+1,fiber:j+1})}">${say("삭제")}</button>`:""}</div>`).join("")}<div>${btn("addFiber:"+i,say("＋ 섬유 추가"))}</div></div>`;
  }
  function form(){
   main.innerHTML=head(draft.id?say("게이지 수정"):say("새 게이지 등록"))+`<form id="editor"><div class="layout"><aside>${photoPanel()}</aside><div><section class="panel"><h2>${say("스와치 정보")}</h2><div class="fields">${input("name",say("스와치 이름"),{extra:`placeholder="${example(say("겨울 가디건 스와치"))}"`})}</div>${select("mode",say("실 구성"),["단사","합사"],say)}${draft.yarns.map((y,i)=>`<h3>${say("실 {number}",{number:i+1})}</h3>${yarnFields(y,i)}${draft.mode==="합사"&&draft.yarns.length>1?btn("dropYarn:"+i,say("실 삭제")):""}`).join("")}${draft.mode==="합사"?btn("addYarn",say("＋ 실 추가")):""}<div class="result" id="blend-result">${blendResult(draft)}</div><label class="field">${say("메모")}<textarea data-path="note" rows="2">${esc(draft.note)}</textarea></label></section>
   <section class="panel"><h2>${say("바늘 정보")}</h2><div class="fields pair">${input("needle.size",say("바늘 크기"),{extra:`placeholder="${example("4.5 mm")}"`})}${input("needle.type",say("바늘 종류"),{extra:`placeholder="${example(say("줄바늘"))}"`})}${input("needle.brand",say("바늘 브랜드"))}${input("needle.material",say("바늘 재질"))}</div></section>${draft.measurements.map(measurement).join("")}${usagePanel()}</div></div><div class="savebar"><button class="primary-button">${say("기록 저장")}</button></div></form>`;
  }
  const dl=pairs=>`<dl>${pairs.map(([key,value])=>`<dt>${esc(key)}</dt><dd>${esc(value||say("미지정"))}</dd>`).join("")}</dl>`;
  function usageDetail(r){
   const {unwashed,washed}=withUsage(r).usage,{stitches,rows,width,height}=swatchSize(r);
   if(yarnUsage(r).yarns.every(y=>y.used===null)&&![stitches,rows,width,height,unwashed,washed].some(trimmed))return "";
   return `<div class="panel usage"><h2>${say("실 소요량")}</h2>${dl([[say("스와치 전체 크기"),[width&&height?`${typed(width)} × ${typed(height)} cm`:"",stitches&&rows?say("{stitches}코 × {rows}단",{stitches:typed(stitches),rows:typed(rows)}):""].filter(Boolean).join(" · ")],[say("마른 스와치 무게"),[unwashed?say("세탁 전 {n}g",{n:typed(unwashed)}):"",washed?say("세탁 후 {n}g",{n:typed(washed)}):""].filter(Boolean).join(" · ")]])}<div class="result">${usageResult(r)}</div></div>`;
  }
  const projectTitle=plan=>{const project=projects?.find(p=>p.key===plan.project);return project?project.title:projects?say("{title} (삭제된 프로젝트)",{title:plan.title}):plan.title;};
  function planResult(r,plan){
   const rows=yarnPlan(r,plan);
   if(rows.every(y=>y.need===null))return amount(plan.stitches)?say("스와치의 실 무게와 전체 크기를 입력하면 계산합니다."):say("예상 작업 코수를 입력하면 필요한 실을 계산합니다.");
   const margin=amount(plan.margin),costs=rows.map((y,i)=>yarnCost(r.yarns[i],y.need));
   const cost=costs.includes(null)?"":`<p>${say("필요한 양의 실값은 약 {price}입니다. 볼이나 콘 단위로 사면 더 들 수 있습니다.",{price:price(r,costs.reduce((sum,n)=>sum+n,0))})}</p>`;
   return `<table><thead><tr><th scope="col">${say("실")}</th><th scope="col">${say("필요")}</th><th scope="col">${say("보유")}</th><th scope="col">${say("부족")}</th></tr></thead><tbody>${rows.map((y,i)=>`<tr><th scope="row">${esc(yarnTitle(y,i))}</th><td>${y.need===null?"—":say("{n}g",{n:count(y.need)})+meters(r.yarns[i],y.need)}</td><td>${y.have===null?"—":say("{n}g",{n:count(y.have)})}</td><td class="${y.short?"short":""}">${y.short===null?"—":y.short?say("{n}g",{n:count(y.short)})+meters(r.yarns[i],y.short):say("없음")}</td></tr>`).join("")}</tbody></table>${cost}<p>${margin?say("여유분 {margin}%를 더한 예상값입니다. 무늬나 손땀이 달라지면 실제 사용량도 달라집니다.",{margin:count(margin)}):say("예상값입니다. 무늬나 손땀이 달라지면 실제 사용량도 달라집니다.")}${rows.length>1?" "+say("실마다 스와치와 같은 비율로 쓴다고 본 값입니다."):""}</p>${usageNotes(r)}`;
  }
  const noWanted={size:"",change:"",stitch:""};let wanted={...noWanted};
  const promptText=(r,plan)=>yarnPrompt(r,{...wanted,margin:plan?.margin,have:plan?.have,locale:getLocale()});
  const refreshPrompt=()=>{if($("#prompt-text"))$("#prompt-text").value=promptText(draft??records.find(r=>r.id===route()[1]),draft?.plans.find(p=>p.id===planId));};
  function promptPanel(r,plan){
   const ready=yarnUsage(r).yarns.every(y=>y.used!==null),field=(key,title,hint)=>`<label class="field">${title}<input data-prompt="${key}" value="${esc(wanted[key])}" placeholder="${hint}"></label>`;
   return `<section class="panel usage"><h2>${say("AI에게 실 소요량 물어보기")}</h2><p class="muted">${say("도안에 모두 몇 코가 들어가는지 몰라도 됩니다. 아래를 적고 복사해, 쓰고 있는 AI에 도안과 함께 붙여 넣으세요.")} ${ready?say("이 스와치의 값은 채워 두었습니다."):say("먼저 실 소요량에 모든 실의 작업 전후 무게를 적어야 AI가 계산할 수 있습니다.")}</p>${field("size",say("뜰 사이즈"),example(say("M (완성 가슴둘레 100cm)")))}${field("change",say("바꿔 뜰 부분"),example(say("소매 5cm 길게, 없으면 비워 두기")))}${field("stitch",say("스와치 무늬"),example(say("메리야스뜨기, 배색뜨기")))}<label class="field">${say("복사할 내용")}<textarea id="prompt-text" rows="8" readonly>${esc(promptText(r,plan))}</textarea></label><p class="muted">${say("도안은 저작권이 있어요. 디자이너가 AI 사용을 막았는지 먼저 확인하세요. 사이즈표와 뜨는 법처럼 필요한 쪽만 올리고, 이름이나 연락처가 적힌 쪽은 빼세요. AI의 학습 사용 설정도 끄는 것이 좋아요.")}</p><div class="actions">${btn("copyPrompt",say("프롬프트 복사"),"primary-button")}</div><p class="muted">${say("AI가 알려 준 예상 작업 코수를 프로젝트 연결에 적으면 부족한 실까지 계산합니다. AI의 계산은 틀릴 수 있습니다. 이상하면 AI에게 계산표를 보여 달라고 해 확인하세요.")}</p></section>`;
  }
  function plansPanel(r){
   const ready=yarnUsage(r).yarns.some(y=>y.per1000!==null),plans=r.plans??[];
   return `<div class="panel usage"><h2>${say("프로젝트에 필요한 실")}</h2>${plans.map(plan=>`<h3>${esc(projectTitle(plan))}</h3><p class="muted">${say("예상 작업 코수 {n}코",{n:esc(count(Number(plan.stitches)))})}</p><div class="result">${planResult(r,plan)}</div><div class="actions"><a class="secondary-button" href="#/gaugebook/plan/${r.id}/${plan.id}">${say("계산 수정")}</a>${btn("dropPlan:"+plan.id,say("연결 해제"),"secondary-button danger")}</div>`).join("")}${ready?`<div class="actions"><a class="secondary-button" href="#/gaugebook/plan/${r.id}">${say("＋ 프로젝트 연결")}</a></div>`:plans.length?"":`<p class="muted">${say("이 스와치에 실 무게와 전체 크기를 입력하면, 프로젝트에 필요한 실과 부족한 양을 계산할 수 있습니다.")}</p>`}</div>`;
  }
  function planForm(){
   const i=draft.plans.findIndex(p=>p.id===planId),plan=draft.plans[i],path="plans."+i;
   const choices=(projects??[]).filter(p=>p.deletedAt===null||p.key===plan.project);
   const missing=plan.project&&!choices.some(p=>p.key===plan.project);
   main.innerHTML=`<div class="pageHead"><a class="back" href="#/gaugebook/record/${draft.id}">← ${esc(draft.name)}</a><h1>${say("프로젝트에 필요한 실")}</h1></div>${projects===null?`<p class="muted">${say("프로젝트 목록을 불러오지 못했습니다. 화면을 새로고침해 주세요.")}</p>`:choices.length||missing?`<form id="planEditor"><section class="panel usage"><div class="fields"><label class="field">${say("프로젝트")}<select data-path="${path}.project" required><option value="">${say("선택해 주세요")}</option>${missing?`<option value="${esc(plan.project)}" selected>${esc(projectTitle(plan))}</option>`:""}${choices.map(p=>`<option value="${esc(p.key)}" ${p.key===plan.project?"selected":""}>${esc(p.title)}</option>`).join("")}</select></label>${number(path+".stitches",say("예상 작업 코수 (코수 × 단수의 합)"),"1",true)}${number(path+".margin",say("여유분 (%)"),"any",false,'max="100"')}</div><p class="muted">${say("부분마다 평균 코수와 단수를 곱해 모두 더하세요. 예: 100코 × 120단 = 12,000코")}</p><h3>${say("가지고 있는 실")}</h3><div class="fields">${draft.yarns.map((y,k)=>number(`${path}.have.${k}`,esc(yarnTitle(y,k))+" (g)")).join("")}</div><p class="muted">${say("선택 입력입니다. 콘사는 지관 무게를 빼고 적으세요.")}</p><div class="result" id="plan-result">${planResult(draft,plan)}</div></section><div class="savebar"><button class="primary-button">${say("계산 저장")}</button></div></form>${promptPanel(draft,plan)}`:`<p class="muted">${say("연결할 프로젝트가 없습니다. 먼저 도안을 프로젝트로 추가해 주세요.")}</p><div class="actions"><a class="primary-button" href="#/projects">${say("프로젝트로 가기")}</a></div>`}`;
  }
  async function savePlan(){
   if(busy)return;
   const plan=draft.plans.find(p=>p.id===planId);
   if(draft.plans.some(p=>p!==plan&&p.project===plan.project))throw Error(say("이미 이 스와치와 연결한 프로젝트입니다."));
   plan.title=projects?.find(p=>p.key===plan.project)?.title??plan.title;
   const isNew=!records.find(r=>r.id===draft.id)?.plans?.some(p=>p.id===planId);
   await store(draft,say("계산을 저장했습니다."));
   trackAnalytics("gaugebook_saved",{record_type:"plan",entry_mode:isNew?"new":"edit"});
  }
  async function store(record,message){
   busy=true;
   try{
    const r=await saveRecord(record);
    records=[r,...records.filter(x=>x.id!==r.id)].sort((a,b)=>b.created.localeCompare(a.created));
    const target="#/gaugebook/record/"+r.id;
    if(location.hash===target)render();else location.hash=target;
    toast(message);
   }finally{busy=false;}
  }
  function detail(r){
   main.innerHTML=head(r.name)+`<div class="layout"><div>${cover(r)}<div class="photoStrip">${r.photos.map((p,i)=>`<button type="button" class="photo-open" data-act="zoom:${i}"><img src="${esc(src(p))}" alt="${say("측정 {number} 사진 확대",{number:r.measurements.findIndex(m=>m.id===p.measurement)+1})}"></button>`).join("")}</div></div><div><div class="panel"><h2>${say("최근 측정 게이지")}</h2><div class="result">${result(latest(r))}</div>${fiberBlend(r)?`<div class="result">${blendResult(r)}</div>`:""}<div class="actions detail-actions"><a class="primary-button" href="#/gaugebook/append/${r.id}">${say("세탁 후 측정 추가")}</a><a class="secondary-button" href="#/gaugebook/edit/${r.id}">${say("수정")}</a>${btn("pickFrom:"+r.id,say("다른 스와치와 비교"))}${btn("delete:"+r.id,say("삭제"),"secondary-button danger")}</div></div><div class="panel"><h2>${say("실과 바늘")}</h2>${dl([[say("실 구성"),say(r.mode)],...r.yarns.map((y,i)=>[say("실 {number}",{number:i+1}),[y.name,say("{count}합",{count:y.strands}),y.maker,y.color,labelText(y),amount(y.price)===null?"":price(r,y.price),percents(yarnFibers(y))||oldFiber(y)].filter(Boolean).join(" · ")]),[say("바늘"),[needle(r),r.needle.type,r.needle.brand,r.needle.material].filter(Boolean).join(" · ")],[say("메모"),r.note]])}</div>${usageDetail(r)}${promptPanel(r)}${plansPanel(r)}${r.measurements.map((m,i)=>`<div class="panel"><h2>${say("측정 {number}",{number:i+1})} · ${esc(stateName(m))}</h2>${dl([[say("측정일"),m.date],[say("실측값"),`${typed(m.width)} × ${typed(m.height)} cm · ${say("{stitches}코 × {rows}단",{stitches:typed(m.stitches),rows:typed(m.rows)})}`],...(i?[[say("첫 측정과 동일한 구간"),m.same?say("확인"):say("미확인")]]:[])])}<div class="result">${result(m)}</div></div>`).join("")}</div></div>`;
  }
  function comparison(list){
   const base=gauge(latest(list[0]));
   const delta=x=>(x>0?"+":"")+decimal(x,1);
   main.innerHTML=head(say("스와치 비교"))+`<p class="muted">${say("각 스와치의 최근 측정값을 비교합니다. 차이는 첫 번째 스와치 기준입니다.")}</p><div class="compare" style="--cols:${list.length}">${list.map((r,i)=>{const m=latest(r),g=gauge(m);return `<article><a href="#/gaugebook/record/${r.id}">${cover(r)}<h3>${esc(r.name)}</h3></a>${dl([[say("실 · 합사"),yarns(r)],[say("바늘 크기"),needle(r)],[say("코 게이지 / 10cm"),say("{n}코",{n:decimal(g.s,1)})],[say("단 게이지 / 10cm"),say("{n}단",{n:decimal(g.r,1)})],[say("측정 상태"),stateName(m)],[say("기준과 차이"),i?say("{stitches}코 · {rows}단",{stitches:delta(g.s-base.s),rows:delta(g.r-base.r)}):say("기준 스와치")]])}</article>`;}).join("")}</div>`;
  }
  const lastMeasurement=()=>[...root.querySelectorAll(".measurement")].at(-1);
  const route=()=>location.hash.replace(/^#\/gaugebook\/?/,"").split("/");
  function render(relabel=false){
   const [page,key,sub]=route();
   if(relabel&&draft){if(page==="plan")planForm();else form();return;}
   draft=null;planId=null;if(!relabel)wanted={...noWanted};
   if(page==="new"){draft=fresh();form();}
   else if(page==="compare"){
    const list=[...new Set((key||"").split(","))].map(k=>records.find(r=>r.id===k)).filter(Boolean);
    if(list.length>=2&&list.length<=4)comparison(list);else library();
   }else if(["record","edit","append","plan"].includes(page)){
    const r=records.find(r=>r.id===key);
    if(!r)main.innerHTML=head(say("기록을 열 수 없습니다"))+`<p class="muted">${say("삭제되었거나 이 브라우저에 없는 기록입니다.")}</p>`;
    else if(page==="record")detail(r);
    else if(page==="plan"){
     draft=withUsage(JSON.parse(JSON.stringify(r)));
     planId=draft.plans.find(p=>p.id===sub)?.id??id();
     if(!draft.plans.some(p=>p.id===planId))draft.plans.push({id:planId,project:"",title:"",stitches:"",margin:"10",have:[]});
     planForm();
    }
    else {
     draft=withUsage(JSON.parse(JSON.stringify(r)));typedCounts.clear();
     // 예전에는 체크만 하고 다른 값을 적을 수 있었다. 저장된 코·단수를 덮어쓰지 않게 그런 기록은 체크를 푼다.
     draft.measurements.forEach((m,i)=>{const first=draft.measurements[0];if(i&&m.same&&(m.stitches!==first.stitches||m.rows!==first.rows))m.same=false;});
     if(page==="append"){draft.measurements.push(washedMeasurement(latest(draft),measure()));}form();if(page==="append")lastMeasurement()?.scrollIntoView();}
   }else library();
  }
  async function saveDraft(){
   if(busy)return;
   if(!draft.measurements.every(gauge))throw Error(say("0보다 큰 측정값을 입력해 주세요."));
   if(usageError(draft))throw Error(usageError(draft));
   if(!draft.name.trim())draft.name=say("스와치 {date}",{date:today()});
   const isNew=!records.some(r=>r.id===draft.id);
   await store(draft,say("기록을 저장했습니다."));
   trackAnalytics("gaugebook_saved",{record_type:"swatch",entry_mode:isNew?"new":"edit"});
  }
  root.addEventListener("submit",async e=>{
   e.preventDefault();
   try{
    if(e.target.id==="editor")await saveDraft();
    else if(e.target.id==="planEditor")await savePlan();
   }catch(err){if(modal.open&&box.querySelector(".error"))box.querySelector(".error").textContent=err.message;else toast(err.message);}
  },{signal});
  let replacement=null;
  async function addPhotos(inputEl){
   const files=Array.from(inputEl.files);if(!files.length)return;
   const target=draft,idx=replacement;replacement=null;
   const mid=idx!==null?draft.photos[idx].measurement:($("#photoMeasurement")?.value||latest(draft).id);
   if((idx!==null&&files.length!==1)||(idx===null&&files.length+draft.photos.length>5))throw Error(say("사진은 기록당 최대 5장, 교체 시 1장만 선택해 주세요."));
   const incoming=[];
   for(const file of files){
    if(!["image/jpeg","image/png","image/webp"].includes(file.type)||file.size>8*1024**2)throw Error(say("JPG, PNG, WebP 형식의 8MB 이하 사진을 선택해 주세요."));
    const data=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(Error(say("사진을 읽지 못했습니다.")));reader.readAsDataURL(file);});
    incoming.push({data,measurement:mid});
   }
   if(draft!==target)return;
   if(idx===null)draft.photos.push(...incoming);else draft.photos[idx]=incoming[0];
   form();
  }
  root.addEventListener("input",e=>{
   const el=e.target;
   if(el.dataset.filter){filters[el.dataset.filter]=el.value;cards();return;}
   if(el.dataset.prompt){wanted[el.dataset.prompt]=el.value;refreshPrompt();return;}
   if(!el.dataset.path||!draft)return;
   const path=el.dataset.path.split("."),key=path.pop(),obj=path.reduce((o,k)=>o[k],draft);
   obj[key]=el.type==="checkbox"?el.checked:el.value;
   if(path[0]==="measurements"){
    // 체크를 풀면 체크하기 전에 적었던 값으로 돌려놓는다.
    if(key==="same"){if(obj.same)typedCounts.set(obj.id,{stitches:obj.stitches,rows:obj.rows});else Object.assign(obj,typedCounts.get(obj.id));}
    followFirst();
    draft.measurements.forEach((m,i)=>{
     $("#result-"+i).innerHTML=result(m);
     if(i&&m.same)for(const key of ["stitches","rows"])$(`[data-path="measurements.${i}.${key}"]`).value=m[key];
    });
    const size=swatchSize(draft);
    root.querySelectorAll("[data-size]").forEach(field=>{field.value=size[field.dataset.size];});
   }
   if(el.dataset.path==="usage.measured")$("#usage-size").innerHTML=usageSize();
   if(path[0]==="yarns"){
    const i=Number(path[1]);
    $("#usage-yarn-"+i).textContent=yarnTitle(draft.yarns[i],i);$("#label-note-"+i).innerHTML=labelNote(draft.yarns[i]);
   }
   if(path[0]==="plans"){
    const plan=draft.plans.find(p=>p.id===planId);
    $("#plan-result").innerHTML=planResult(draft,plan);$("#prompt-text").value=promptText(draft,plan);
   }
   if(["usage","yarns","measurements"].includes(path[0]))$("#usage-result").innerHTML=usageResult(draft);
   if(path[0]==="yarns")$("#blend-result").innerHTML=blendResult(draft);
  },{signal});
  root.addEventListener("change",async e=>{
   const el=e.target;
   if(["camera","file"].includes(el.id)){try{await addPhotos(el);}catch(err){toast(err.message);}el.value="";return;}
   if(el.dataset.path==="mode"){
    if(draft.mode==="단사"&&draft.yarns.length>1&&!confirm(say("첫 번째 실만 남기고 단사로 변경할까요?")))draft.mode="합사";
    if(draft.mode==="단사"){draft.yarns=draft.yarns.slice(0,1);draft.yarns[0].strands=1;draft.plans.forEach(p=>p.have.splice(1));}
    if(draft.mode==="합사"&&draft.yarns.length===1){draft.yarns.push(yarn());draft=withUsage(draft);}
    form();
   }else if(el.dataset.path==="currency"){
    root.querySelectorAll("[data-currency-name]").forEach(name=>{name.textContent=currencyName(draft.currency);});
    root.querySelectorAll('[data-path$=".price"]').forEach(field=>{field.placeholder=priceHint(draft.currency);});
   }else if(el.dataset.path?.endsWith(".stage"))form();
   else if(el.dataset.path?.endsWith(".same")){form();$(`[data-path="${el.dataset.path}"]`).focus();}
  },{signal});
  root.addEventListener("click",async e=>{
   const el=e.target.closest("[data-act]");if(!el)return;
   const [act,k]=el.dataset.act.split(":");
   try{
    switch(act){
     case "close":modal.close();break;
     case "grid":
     case "list":listView=act==="list";library();$(`[data-act="${act}"]`).focus();break;
     case "pick":picking=!picking;selected=[];library();break;
     case "pickFrom":selected=[k];picking=true;location.hash="/gaugebook/";break;
     case "select":if(selected.includes(k))selected=selected.filter(x=>x!==k);else if(selected.length<4)selected.push(k);else toast(say("최대 4개까지 선택할 수 있습니다."));cards();break;
     case "compare":location.hash="/gaugebook/compare/"+selected.join(",");break;
     case "filters":filtersOpen=!filtersOpen;library();break;
     case "reset":filters={q:"",needle:"",mode:"",stage:"",sort:"new"};library();break;
     case "addYarn":draft.yarns.push(yarn());draft=withUsage(draft);form();break;
     case "dropYarn":draft.yarns.splice(Number(k),1);draft.plans.forEach(p=>p.have.splice(Number(k),1));form();break;
     case "addFiber":{const list=draft.yarns[k].fibers;list.push({name:"",percent:""});form();$(`[data-path="yarns.${k}.fibers.${list.length-1}.name"]`).focus();break;}
     case "dropFiber":{const [i,j]=k.split(".");draft.yarns[i].fibers.splice(Number(j),1);form();$(`[data-act="addFiber:${i}"]`).focus();break;}
     case "copyPrompt":{
      // 클립보드 권한이 막히거나 응답이 없는 브라우저가 있어, 누른 순간 바로 되는 선택 복사를 먼저 쓴다. 실패해도 글은 선택된 채로 남는다.
      const text=$("#prompt-text");
      text.focus({preventScroll:true});text.setSelectionRange(0,text.value.length);
      if(!document.execCommand("copy"))try{await navigator.clipboard.writeText(text.value);}
      catch{throw Error(say("복사하지 못했습니다. 선택된 글을 직접 복사해 주세요."));}
      trackAnalytics("prompt_copied",{prompt_type:"yarn_usage"});
      toast(say("프롬프트를 복사했습니다."));break;
     }
     case "dropPlan":{
      const r=records.find(x=>x.id===route()[1]);
      if(busy||!r||!confirm(say("이 프로젝트와의 연결과 계산을 지울까요? 스와치와 프로젝트는 그대로 남습니다.")))break;
      await store({...r,plans:r.plans.filter(p=>p.id!==k)},say("연결을 해제했습니다."));break;
     }
     case "upload":replacement=null;$("#file").multiple=true;$("#file").click();break;
     case "camera":replacement=null;$("#camera").click();break;
     case "replace":replacement=Number(k);$("#file").multiple=false;$("#file").click();break;
     case "cover":draft.photos.unshift(draft.photos.splice(Number(k),1)[0]);form();break;
     case "remove":draft.photos.splice(Number(k),1);form();break;
     case "zoom":{const r=draft||records.find(x=>x.id===route()[1]);show(`<img class="lightbox" src="${esc(src(r.photos[Number(k)]))}" alt="${say("편물 확대 사진")}">`);break;}
     case "delete":if(confirm(say("이 스와치의 측정 기록과 사진을 모두 삭제할까요?"))){await transact("readwrite",store=>store.delete(k));records=records.filter(r=>r.id!==k);selected=selected.filter(x=>x!==k);location.hash="/gaugebook/";toast(say("기록을 삭제했습니다."));}break;
    }
   }catch(err){toast(err.message);}
  },{signal});
  signal.addEventListener("abort",subscribeLocale(()=>{if(ready)render(true);}));
  window.addEventListener("hashchange",()=>{
   if(!ready||!/^#\/gaugebook(?:\/|$)/.test(location.hash))return;
   modal.close();render();window.scrollTo(0,0);
   if(route()[0]==="append")lastMeasurement()?.scrollIntoView();
  },{signal});
  (async()=>{
   try{
    [records,projects]=await Promise.all([transact("readonly",store=>store.getAll()),listProjects().catch(()=>null)]);
    records.sort((a,b)=>b.created.localeCompare(a.created));projects?.sort((a,b)=>(b.lastWorkedAt??b.createdAt)-(a.lastWorkedAt??a.createdAt));
    if(!signal.aborted){ready=true;render();}
   }catch(err){if(!signal.aborted)main.textContent=err.message;}
  })();
  return ()=>{events.abort();clearTimeout(toastTimer);void database.then(db=>db.close(),()=>{});};
}
