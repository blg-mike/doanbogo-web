// 한국어 외 언어의 AI용 실 소요량 프롬프트. 한국어 원문은 gaugebook.js의 yarnPrompt에 있고, 규칙을 바꾸면 여기도 함께 고친다.
// 숫자와 사용자가 적은 이름은 그대로 두고, 모르는 값은 null로 받아 언어마다 "모름"으로 적는다.
const or=(value,unknown,unit="")=>value===null?unknown:value+unit;

const languages={
 en:{
  stages:{"세탁 전":"before washing","세탁 후 완전 건조":"washed and fully dry","블로킹 후 완전 건조":"blocked and fully dry"},
  unknown:"unknown",stageUnknown:"state of the swatch unknown",
  info:(v,u)=>`Work out how many grams and how many metres of yarn I need to make the attached pattern in my chosen size.

[My details]
- Size: ${v.size||"(write it here)"}
- Changes to the pattern (length, sleeves, etc.): ${v.change||"none"}
- Stitch pattern of my swatch: ${v.stitch||u}
- My whole swatch: ${or(v.stitches,u)} stitches × ${or(v.rows,u)} rows, width ${or(v.width,u," cm")} × height ${or(v.height,u," cm")}${v.partial?" (taken from a gauge measurement, so it may be only part of the swatch)":""}
- My gauge (10 × 10 cm, ${v.stage}): ${or(v.gaugeStitches,u)} stitches × ${or(v.gaugeRows,u)} rows`,
  yarn:(y,u)=>`- Yarn ${y.number}${y.name}: weight used in the swatch ${or(y.used,u," g")}${y.plies?` (all ${y.plies} strands together)`:""}, label ${y.label??u}, amount I have ${or(y.have,u," g")}`,
  held:"- The yarns are held together. I knitted all of the yarns above as one strand. It is not colorwork.",
  colorwork:"- It is colorwork. I changed between the yarns above from stitch to stitch.",
  heavier:(swatch,total)=>`- The finished swatch weighs ${swatch} g but the yarns used add up to only ${total} g. I may have weighed something wrong.`,
  roughYarn:"Yarn",roughJoin:"; ",
  rough:ranges=>`- The yarn weights may have been measured in whole grams. Then the amount really used in the swatch is between: ${ranges}. In the first line of "Points to check", say for each yarn from how many to how many grams the weight needed could vary because of this. For yarns held together, use the error of the yarn with the greatest swatch weight. Add that weighing again to 0.1 g makes it accurate.`,
  margin:n=>`- Extra allowance: ${n}%`,
  body:`[Before you start]
- Find my size in the pattern and first check which number in each list of numbers belongs to it.
- If the size, the gauge or the weight of yarn used in the swatch is missing, or part of the pattern cannot be read, do not calculate. Ask me for what you need. Do not fill gaps by guessing.
- Do not stop because a label is "unknown". Search by the yarn name for the weight and length of one ball as stated by the maker or a shop. Use only values you actually found; do not guess or use the values of a similarly named yarn.
- For every label, whether I gave it or you found it, first check length ÷ weight. Knitting yarn is usually 1–20 m per gram. More than 50 m per gram, or 0.1 m or less, means the label values are wrong. Do not calculate with them; ask me to check the label weight and length.
- If only the stitch and row counts of the swatch are unknown, do not ask. Work them out from the swatch width and height and my gauge. If the width and height are unknown too, ask me.
- If it says the swatch size may be only part of the swatch, first ask me whether it is the size of the whole swatch. Calculating from a part gives far too much yarn.
- If I gave my size as a measurement and it is not clear whether it is body or finished size, ask me.
- If my gauge was measured in a different state from the pattern gauge (washed, blocked, etc.), say under "Points to check" that the finished size may differ.
- If my swatch stitch differs from the main stitch of the pattern, each stitch uses a different amount of yarn. Say under "Points to check" that the result may be off. If the stitch pattern is "unknown", assume stockinette for knitting and single crochet (US) for crochet.

[How to calculate]
1. List every part to be worked, e.g. back, front, 2 sleeves, ribbing, neckband, button band, pockets. Double the parts that are made twice.
2. Split each part into sections where the stitch count changes, and for each section work out "average stitches × rows = number of stitches".
   - For even increases or decreases, the average is (first stitch count + last stitch count) ÷ 2.
   - In the round, one round counts as one row. For short rows, count only the stitches actually worked.
   - Where the pattern gives a length ("work until it measures ... cm"), get the rows from my row gauge: length ÷ 10 × rows per 10 cm.
   - If a stitch pattern or colorwork works a stitch more than once, add those stitches.
3. Add up all sections to get the estimated total number of stitches.
4. Work out the weight needed for each yarn.
   - Weight per 1,000 stitches = weight used in the swatch ÷ (swatch stitches × rows) × 1,000
   - Weight needed = weight per 1,000 stitches × total stitches ÷ 1,000 × (1 + allowance ÷ 100), rounded up to 1 g
   - When yarns are held together, every yarn is in every stitch. Calculate each yarn with the full stitch total and do not multiply by the number of strands again.
   - Strands held together use almost the same length. If the swatch weights, converted to length and divided by the number of strands, differ by more than 20% between yarns, that is a scale error. The yarn with the greatest swatch weight (g) has the smallest error, so match the other yarns to its length, work out the weights again and give only those values. If they differ by more than 3 times, it is not a scale error but a wrong label or weight. Do not calculate; tell me which value looks wrong and ask.
   - For colorwork, calculate each color separately: weight per 1,000 stitches from the swatch stitches in that color, times the pattern stitches in that color. If you do not know the swatch stitches per color, ask me.
   - Always give the length needed (m) for every yarn too: weight needed × label length ÷ label weight, rounded up to 1 m.
   - If you cannot find the label of a yarn that is held together with others, take the length of one strand of a yarn whose length is known and multiply it by the number of strands of this yarn. If no number is given, it is 1 strand.
   - If the length still cannot be worked out, write "label needed" in the length column.
5. Check the sums and products with code if you can run it; otherwise calculate them twice.

[Review]
- If the pattern states the yarn needed for my size, compare it with my result before the allowance. Compare lengths (m) if both are known, otherwise weights. For yarns held together, compare the length of a single strand on both sides.
- If my result is more than twice or less than half the pattern's amount, do not give the yarn needed. Find out which value looks wrong (size, swatch size, yarn weight or label) and ask me.
- Work out the finished size if I work the pattern's stitch counts at my gauge. Width = stitches ÷ stitches per 10 cm × 10. For height, keep parts given in cm as in the pattern; for parts given in rows use rows ÷ rows per 10 cm × 10.

[How to answer]
Do all the calculations and the review, but do not show the working. Give only the four items below, briefly. No greeting, no other tables, no extra explanation.
1. Yarn needed: one table. Yarn | Weight needed (g) | Length needed (m). Add a "Short by (g)" column only if I gave the amount I have for a yarn. One number per yarn, and never leave the length column empty. For yarns whose label you searched for, add one line below the table: "Label found: yarn name, weight g, length m, source". For yarns marked "label needed", ask me in one line for the weight and length on the label.
2. Values for my Gaugebook: estimated total stitches (  ), allowance (  )%
3. Finished size at my gauge: one table. Part | Pattern | My gauge. Use chest circumference, total length and sleeve length (width and height if it is not a garment). Below it, say in one simple line how much bigger or smaller it is than the pattern. If the width differs by more than 5%, also name the size in the same pattern that comes closest to what I want and its chest circumference at my gauge.
4. Points to check: at most 3, one per line, most important first, and only things that could change the result a lot. Always include it if the result differs from the pattern's yarn amount by more than 20%. If there is nothing, write "None".
At the very end write only "Tell me if you want the calculation table." If I ask for it, show Part | Average stitches | Rows | Pieces | Number of stitches | Where in the pattern.
Answer in simple English.`,
 },
 ja:{
  stages:{"세탁 전":"洗濯前","세탁 후 완전 건조":"洗濯後・完全乾燥","블로킹 후 완전 건조":"ブロッキング後・完全乾燥"},
  unknown:"不明",stageUnknown:"測定時の状態は不明",
  info:(v,u)=>`添付した編み図を、私が選んだサイズで編むときに糸が何g、何m必要か計算してください。

[私の情報]
- 編むサイズ: ${v.size||"(ここに書く)"}
- 変更する部分(着丈、袖丈など): ${v.change||"なし"}
- スワッチの模様: ${v.stitch||u}
- スワッチ全体: ${or(v.stitches,u,"目")} × ${or(v.rows,u,"段")}、幅 ${or(v.width,u,"cm")} × 高さ ${or(v.height,u,"cm")}${v.partial?"(測定記録の値なので、スワッチの一部かもしれません)":""}
- 私のゲージ(10×10cm、${v.stage}): ${or(v.gaugeStitches,u,"目")} × ${or(v.gaugeRows,u,"段")}`,
  yarn:(y,u)=>`- 糸${y.number}${y.name}: スワッチに使った重さ ${or(y.used,u,"g")}${y.plies?`(${y.plies}本すべて)`:""}、ラベル ${y.label??u}、手持ちの量 ${or(y.have,u,"g")}`,
  held:"- 引き揃えです。上の糸をすべて一緒に持って1目ずつ編みました。配色編みではありません。",
  colorwork:"- 配色編みです。上の糸を目ごとに替えながら編みました。",
  heavier:(swatch,total)=>`- 完成したスワッチは${swatch}gですが、使った糸は合計${total}gです。重さを量り間違えたかもしれません。`,
  roughYarn:"糸",roughJoin:"、",
  rough:ranges=>`- 糸の重さは1g単位で量った値かもしれません。その場合、スワッチに実際に使った量は${ranges}の間です。「確認すること」の1行目に、この誤差で必要な重さが糸ごとに何gから何gまで変わりうるかを書いてください。引き揃えの場合は、スワッチに使った重さが一番大きい糸の誤差で計算してください。0.1g単位で量り直すと正確になることも書いてください。`,
  margin:n=>`- 余裕分: ${n}%`,
  body:`[始める前に]
- 編み図から私のサイズを探し、並んだ数字の何番目を読むのかを最初に確認してください。
- サイズ、ゲージ、スワッチに使った糸の重さが空欄だったり、編み図に読めない部分があったりする場合は、計算せずに何が必要か質問してください。推測で埋めないでください。
- ラベルが「不明」の糸があっても止まらないでください。糸の名前で、メーカーや販売店に書かれた1玉の重さと長さを検索して使ってください。実際に見つけた値だけを使い、似た名前の別の糸の値を使ったり推測したりしないでください。
- 私が書いたラベルでも検索したラベルでも、まず長さ ÷ 重さを確認してください。編み糸は普通1gあたり1～20mです。1gあたり50mを超える、または0.1m以下なら、ラベルの値が間違っています。その値で計算せず、ラベルの重さと長さを確認し直すよう私に頼んでください。
- スワッチの目数と段数だけが不明なら、質問せずにスワッチの幅・高さと私のゲージから求めてください。幅・高さも不明なら質問してください。
- スワッチのサイズが一部かもしれないと書いてある場合は、全体を測った値かどうかを先に質問してください。一部のサイズで計算すると糸が多く出すぎます。
- サイズを寸法で書いていて、ヌード寸法か仕上がり寸法かはっきりしない場合は質問してください。
- 私のゲージを測った状態が編み図のゲージの状態(洗濯・ブロッキング後など)と違う場合は、仕上がりサイズが変わる可能性を「確認すること」に書いてください。
- スワッチの模様が編み図の主な模様と違うと、1目に使う糸の量が変わります。結果がずれる可能性を「確認すること」に書いてください。模様が「不明」なら、棒針はメリヤス編み、かぎ針は細編みとして計算してください。

[計算方法]
1. 編む部分をすべて分けてください。例: 後ろ身頃、前身頃、袖2枚、ゴム編み、衿ぐり、前立て、ポケット。同じものを2枚編む部分は2倍にします。
2. 各部分を目数が変わる区間に分け、区間ごとに「平均目数 × 段数 = 目の数」を求めてください。
   - 増し目・減らし目が均等に続く場合、平均目数は(最初の目数 + 最後の目数) ÷ 2です。
   - 輪編みは1周を1段と数え、引き返し編みは実際に編んだ目だけを数えます。
   - 「○cmまで編む」のように長さで書かれた部分は、私の段数ゲージで段数を求めます。長さ ÷ 10 × 10cmあたりの段数。
   - 1目を何度も編む模様や配色がある場合は、その分を目の数に足してください。
3. すべての区間を足して、全体の予想目数を求めてください。
4. 糸ごとに必要な重さを計算してください。
   - 1,000目あたりの重さ = スワッチに使った糸の重さ ÷ (スワッチの目数 × 段数) × 1,000
   - 必要な重さ = 1,000目あたりの重さ × 全体の目数 ÷ 1,000 × (1 + 余裕分 ÷ 100)、1g単位で切り上げ
   - 引き揃えでは、すべての糸がすべての目に入ります。糸ごとに全体の目数で別々に計算し、引き揃え本数をもう一度掛けないでください。
   - 引き揃えた糸はほぼ同じ長さを使います。スワッチに使った重さを長さに換算して本数で割った値が糸どうしで20%を超えて違う場合は、はかりの誤差です。スワッチに使った重さ(g)が一番大きい糸が最も誤差が小さいので、その糸の長さに他の糸を合わせて必要な重さを計算し直し、その値だけを答えてください。3倍を超えて違う場合は、はかりの誤差ではなくラベルか重さが間違っています。計算せず、どの値がおかしいかを伝えて私に聞いてください。
   - 配色編みは色ごとに計算します。スワッチでその色を編んだ目数から出した1,000目あたりの重さに、編み図でその色を編む目数を掛けます。スワッチの色別の目数が分からなければ質問してください。
   - 糸ごとに必要な長さ(m)も必ず求めてください。必要な重さ × ラベルの長さ ÷ ラベルの重さ、1m単位で切り上げ。
   - 検索してもラベルが見つからない糸が引き揃えの場合は、長さが分かる別の糸の1本分の長さに、この糸の本数を掛けてください。本数が書かれていなければ1本です。
   - それでも長さを求められない場合は、長さの欄に「ラベルが必要」と書いてください。
5. 足し算と掛け算は、コードを実行できるならコードで、できなければもう一度計算して確認してください。

[確認]
- 編み図に私のサイズの糸の必要量が書かれている場合は、余裕分を足す前の結果と比べてください。両方の長さ(m)が分かれば長さで、分からなければ重さで比べます。引き揃えの場合は、どちらも1本分の長さで比べてください。
- 結果が編み図の必要量の2倍を超えるか半分より少ない場合は、必要な糸を答えないでください。サイズ、スワッチの大きさ、糸の重さ、ラベルのどの値がおかしいかを探して、私に聞いてください。
- 編み図の目数どおりに私のゲージで編んだときの仕上がりサイズを求めてください。幅は目数 ÷ 10cmあたりの目数 × 10。高さは、cmで編む部分は編み図のまま、段数で編む部分は段数 ÷ 10cmあたりの段数 × 10です。

[答え方]
計算と確認は最後まで行い、途中の過程は書かずに次の4つだけを短く答えてください。あいさつ、他の表、補足の説明は不要です。
1. 必要な糸: 表を1つ。糸 | 必要な重さ(g) | 必要な長さ(m)。手持ちの量を書いた糸があるときだけ「不足する重さ(g)」の欄を足してください。糸ごとに数字は1つだけ書き、長さの欄は空けないでください。ラベルを検索した糸は、表の下に「検索したラベル: 糸の名前、重さg、長さm、見つけた場所」を1行で書いてください。「ラベルが必要」の糸は、ラベルの重さと長さを教えてほしいと1行で書いてください。
2. 「ゲージ記録」に書く値: 予想総目数 (  )目、余裕分 (  )%
3. 私のゲージでの仕上がりサイズ: 表を1つ。部分 | 編み図 | 私のゲージ。部分は胸囲、着丈、袖丈(服でなければ幅、高さ)。表の下に、編み図よりどれくらい大きいか小さいかを1行でやさしく書いてください。幅が5%を超えて違う場合は、同じ編み図の中で私の希望に一番近いサイズと、そのサイズを私のゲージで編んだときの胸囲も教えてください。
4. 確認すること: 結果が大きく変わる可能性があるものだけを、重要な順に3つまで、1行に1つずつ。編み図の必要量と20%を超えて違う場合は必ず入れてください。なければ「なし」
最後に「計算表が必要なら教えてください。」とだけ書き、私が頼んだら、部分 | 平均目数 | 段数 | 枚数 | 目の数 | 編み図の場所 の表で見せてください。
やさしい日本語で答えてください。`,
 },
 de:{
  stages:{"세탁 전":"vor dem Waschen","세탁 후 완전 건조":"gewaschen und ganz trocken","블로킹 후 완전 건조":"gespannt und ganz trocken"},
  unknown:"unbekannt",stageUnknown:"Zustand beim Messen unbekannt",
  info:(v,u)=>`Berechne, wie viel Gramm und wie viel Meter Garn ich brauche, um die angehängte Anleitung in meiner Größe zu arbeiten.

[Meine Angaben]
- Größe: ${v.size||"(hier eintragen)"}
- Änderungen (Länge, Ärmel usw.): ${v.change||"keine"}
- Muster meiner Maschenprobe: ${v.stitch||u}
- Meine ganze Maschenprobe: ${or(v.stitches,u)} Maschen × ${or(v.rows,u)} Reihen, Breite ${or(v.width,u," cm")} × Höhe ${or(v.height,u," cm")}${v.partial?" (aus einer Messung übernommen, daher vielleicht nur ein Teil der Maschenprobe)":""}
- Meine Maschenprobe auf 10 × 10 cm (${v.stage}): ${or(v.gaugeStitches,u)} Maschen × ${or(v.gaugeRows,u)} Reihen`,
  yarn:(y,u)=>`- Garn ${y.number}${y.name}: Verbrauch für die Maschenprobe ${or(y.used,u," g")}${y.plies?` (alle ${y.plies} Fäden zusammen)`:""}, Banderole ${y.label??u}, vorhandene Menge ${or(y.have,u," g")}`,
  held:"- Die Garne werden zusammen gehalten. Ich habe alle oben genannten Garne gemeinsam als einen Faden verarbeitet. Es ist kein Farbmuster.",
  colorwork:"- Es ist ein Farbmuster. Ich habe zwischen den oben genannten Garnen Masche für Masche gewechselt.",
  heavier:(swatch,total)=>`- Die fertige Maschenprobe wiegt ${swatch} g, das verbrauchte Garn aber zusammen nur ${total} g. Vielleicht habe ich falsch gewogen.`,
  roughYarn:"Garn",roughJoin:"; ",
  rough:ranges=>`- Die Garngewichte sind vielleicht nur auf ganze Gramm gewogen. Dann liegt der tatsächliche Verbrauch der Maschenprobe hier: ${ranges}. Nenne in der ersten Zeile von „Zu prüfen“ für jedes Garn, von wie viel bis wie viel Gramm der Bedarf dadurch schwanken kann. Nimm bei zusammen gehaltenen Garnen den Fehler des Garns mit dem größten Gewicht in der Maschenprobe. Schreibe dazu, dass Wiegen auf 0,1 g das Ergebnis genau macht.`,
  margin:n=>`- Reserve: ${n} %`,
  body:`[Bevor du anfängst]
- Suche meine Größe in der Anleitung und prüfe zuerst, die wievielte Zahl in den Zahlenreihen dazu gehört.
- Wenn Größe, Maschenprobe oder der Garnverbrauch der Maschenprobe fehlen oder ein Teil der Anleitung nicht lesbar ist, rechne nicht, sondern frage mich nach dem, was fehlt. Rate nicht.
- Höre nicht auf, wenn eine Banderole „unbekannt“ ist. Suche mit dem Garnnamen nach Gewicht und Lauflänge eines Knäuels beim Hersteller oder in einem Shop. Verwende nur Werte, die du wirklich gefunden hast; rate nicht und nimm keine Werte eines ähnlich benannten Garns.
- Prüfe bei jeder Banderole, ob von mir angegeben oder gefunden, zuerst Lauflänge ÷ Gewicht. Strickgarn hat meist 1–20 m pro Gramm. Mehr als 50 m oder höchstens 0,1 m pro Gramm bedeutet, dass die Angaben falsch sind. Rechne nicht damit, sondern bitte mich, Gewicht und Lauflänge zu prüfen.
- Wenn nur die Maschen- und Reihenzahl der Maschenprobe unbekannt ist, frage nicht, sondern berechne sie aus Breite, Höhe und meiner Maschenprobe auf 10 cm. Sind auch Breite und Höhe unbekannt, frage mich.
- Wenn dort steht, dass die Größe vielleicht nur einen Teil der Maschenprobe betrifft, frage mich zuerst, ob es die ganze Maschenprobe ist. Mit einem Teil kommt viel zu viel Garn heraus.
- Wenn ich die Größe als Maß angegeben habe und unklar ist, ob Körpermaß oder fertiges Maß gemeint ist, frage mich.
- Wenn meine Maschenprobe in einem anderen Zustand gemessen wurde als die der Anleitung (gewaschen, gespannt usw.), schreibe unter „Zu prüfen“, dass die fertige Größe abweichen kann.
- Wenn mein Muster vom Hauptmuster der Anleitung abweicht, braucht jede Masche anders viel Garn. Schreibe unter „Zu prüfen“, dass das Ergebnis abweichen kann. Ist das Muster „unbekannt“, nimm beim Stricken glatt rechts und beim Häkeln feste Maschen an.

[Berechnung]
1. Teile alles in seine Teile auf, z. B. Rückenteil, Vorderteil, 2 Ärmel, Bündchen, Halsausschnitt, Knopfleiste, Taschen. Verdopple Teile, die zweimal gearbeitet werden.
2. Teile jedes Teil in Abschnitte, in denen sich die Maschenzahl ändert, und berechne je Abschnitt „durchschnittliche Maschen × Reihen = Anzahl Maschen“.
   - Bei gleichmäßigen Zu- oder Abnahmen ist der Durchschnitt (erste Maschenzahl + letzte Maschenzahl) ÷ 2.
   - In Runden zählt eine Runde als eine Reihe. Bei verkürzten Reihen zählen nur die wirklich gearbeiteten Maschen.
   - Steht dort eine Länge („bis ... cm stricken“), berechne die Reihen aus meiner Maschenprobe: Länge ÷ 10 × Reihen auf 10 cm.
   - Wird eine Masche im Muster oder Farbmuster mehrmals gearbeitet, zähle diese Maschen dazu.
3. Addiere alle Abschnitte zur geschätzten Gesamtzahl der Maschen.
4. Berechne für jedes Garn das benötigte Gewicht.
   - Gewicht je 1.000 Maschen = Garnverbrauch der Maschenprobe ÷ (Maschen × Reihen der Maschenprobe) × 1.000
   - Benötigtes Gewicht = Gewicht je 1.000 Maschen × Gesamtmaschen ÷ 1.000 × (1 + Reserve ÷ 100), auf 1 g aufgerundet
   - Bei zusammen gehaltenen Garnen steckt jedes Garn in jeder Masche. Rechne jedes Garn einzeln mit allen Maschen und multipliziere nicht noch einmal mit der Fadenzahl.
   - Zusammen gehaltene Fäden verbrauchen fast die gleiche Länge. Weichen die Gewichte der Maschenprobe, in Länge umgerechnet und durch die Fadenzahl geteilt, um mehr als 20 % voneinander ab, ist das ein Wiegefehler. Das Garn mit dem größten Gewicht (g) in der Maschenprobe hat den kleinsten Fehler. Gleiche die anderen Garne an seine Länge an, berechne die Gewichte neu und nenne nur diese Werte. Weichen sie um mehr als das 3-Fache ab, ist es kein Wiegefehler, sondern eine falsche Banderole oder ein falsches Gewicht. Rechne nicht, sondern sag mir, welcher Wert seltsam ist, und frag nach.
   - Rechne bei Farbmustern jede Farbe einzeln: Gewicht je 1.000 Maschen aus den Maschen dieser Farbe in der Maschenprobe, mal die Maschen dieser Farbe in der Anleitung. Kennst du die Maschen je Farbe in der Maschenprobe nicht, frage mich.
   - Gib für jedes Garn immer auch die benötigte Länge (m) an: benötigtes Gewicht × Lauflänge ÷ Knäuelgewicht, auf 1 m aufgerundet.
   - Findest du die Banderole eines zusammen gehaltenen Garns nicht, nimm die Länge eines Fadens eines Garns mit bekannter Länge und multipliziere sie mit der Fadenzahl dieses Garns. Ist keine Zahl angegeben, ist es 1 Faden.
   - Lässt sich die Länge trotzdem nicht berechnen, schreibe „Banderole nötig“ in die Spalte Länge.
5. Prüfe Summen und Produkte mit Code, wenn du ihn ausführen kannst, sonst rechne ein zweites Mal nach.

[Prüfung]
- Nennt die Anleitung den Garnverbrauch für meine Größe, vergleiche ihn mit meinem Ergebnis ohne Reserve. Vergleiche Längen (m), wenn beide bekannt sind, sonst Gewichte. Vergleiche bei zusammen gehaltenen Garnen auf beiden Seiten die Länge eines einzelnen Fadens.
- Ist mein Ergebnis mehr als doppelt oder weniger als halb so groß wie in der Anleitung, nenne den Garnbedarf nicht. Finde heraus, welcher Wert seltsam ist (Größe, Maße der Maschenprobe, Garngewicht oder Banderole), und frag mich.
- Berechne die fertige Größe, wenn ich die Maschenzahlen der Anleitung mit meiner Maschenprobe arbeite. Breite = Maschen ÷ Maschen auf 10 cm × 10. Bei der Höhe bleiben Angaben in cm wie in der Anleitung; bei Angaben in Reihen gilt Reihen ÷ Reihen auf 10 cm × 10.

[Antwort]
Führe alle Berechnungen und die Prüfung durch, zeige aber keinen Rechenweg. Gib nur die vier Punkte unten kurz an. Keine Begrüßung, keine weiteren Tabellen, keine Zusatzerklärungen.
1. Benötigtes Garn: eine Tabelle. Garn | Benötigtes Gewicht (g) | Benötigte Länge (m). Ergänze die Spalte „Es fehlen (g)“ nur, wenn ich für ein Garn die vorhandene Menge angegeben habe. Eine Zahl je Garn, und lass die Spalte Länge nie leer. Für Garne, deren Banderole du gesucht hast, schreibe unter die Tabelle eine Zeile: „Gefundene Banderole: Garnname, Gewicht g, Länge m, Quelle“. Bei „Banderole nötig“ bitte mich in einer Zeile um Gewicht und Lauflänge.
2. Werte für „Maschenproben“: geschätzte Gesamtmaschen (  ), Reserve (  ) %
3. Fertige Größe mit meiner Maschenprobe: eine Tabelle. Maß | Anleitung | Meine Maschenprobe. Nimm Brustumfang, Gesamtlänge und Ärmellänge (Breite und Höhe, wenn es kein Kleidungsstück ist). Schreibe darunter in einer einfachen Zeile, wie viel größer oder kleiner es als in der Anleitung wird. Weicht die Breite um mehr als 5 % ab, nenne auch die Größe derselben Anleitung, die meinem Wunsch am nächsten kommt, und ihren Brustumfang mit meiner Maschenprobe.
4. Zu prüfen: höchstens 3 Punkte, einer je Zeile, das Wichtigste zuerst, und nur was das Ergebnis stark ändern kann. Weicht das Ergebnis um mehr als 20 % vom Garnverbrauch der Anleitung ab, nenne es immer. Gibt es nichts, schreibe „Nichts“.
Schreibe ganz am Ende nur „Sag Bescheid, wenn du die Rechentabelle möchtest.“ Wenn ich danach frage, zeige Teil | Durchschnittliche Maschen | Reihen | Anzahl Teile | Anzahl Maschen | Stelle in der Anleitung.
Antworte in einfachem Deutsch.`,
 },
 da:{
  stages:{"세탁 전":"før vask","세탁 후 완전 건조":"vasket og helt tør","블로킹 후 완전 건조":"blokket og helt tør"},
  unknown:"ukendt",stageUnknown:"prøvens tilstand er ukendt",
  info:(v,u)=>`Beregn, hvor mange gram og hvor mange meter garn jeg skal bruge til den vedhæftede opskrift i min størrelse.

[Mine oplysninger]
- Størrelse: ${v.size||"(skriv her)"}
- Ændringer (længde, ærmer osv.): ${v.change||"ingen"}
- Mønster i min strikkeprøve: ${v.stitch||u}
- Hele min strikkeprøve: ${or(v.stitches,u)} masker × ${or(v.rows,u)} pinde, bredde ${or(v.width,u," cm")} × højde ${or(v.height,u," cm")}${v.partial?" (hentet fra en måling, så det er måske kun en del af prøven)":""}
- Min strikkefasthed (10 × 10 cm, ${v.stage}): ${or(v.gaugeStitches,u)} masker × ${or(v.gaugeRows,u)} pinde`,
  yarn:(y,u)=>`- Garn ${y.number}${y.name}: brugt til prøven ${or(y.used,u," g")}${y.plies?` (alle ${y.plies} tråde tilsammen)`:""}, etiket ${y.label??u}, mængde jeg har ${or(y.have,u," g")}`,
  held:"- Garnerne holdes sammen. Jeg strikkede alle garnerne ovenfor som én tråd. Det er ikke farvestrik.",
  colorwork:"- Det er farvestrik. Jeg skiftede mellem garnerne ovenfor fra maske til maske.",
  heavier:(swatch,total)=>`- Den færdige prøve vejer ${swatch} g, men det brugte garn vejer kun ${total} g i alt. Jeg har måske vejet forkert.`,
  roughYarn:"Garn",roughJoin:"; ",
  rough:ranges=>`- Garnet er måske kun vejet i hele gram. Så ligger det faktiske forbrug i prøven her: ${ranges}. Skriv i første linje af "Tjek dette", fra hvor mange til hvor mange gram behovet for hvert garn kan svinge på grund af det. For garner, der holdes sammen, bruges fejlen for garnet med den største vægt i prøven. Tilføj, at resultatet bliver præcist, hvis jeg vejer igen med 0,1 g nøjagtighed.`,
  margin:n=>`- Ekstra: ${n} %`,
  body:`[Før du går i gang]
- Find min størrelse i opskriften, og tjek først, hvilket tal i talrækkerne der hører til den.
- Hvis størrelsen, strikkefastheden eller vægten af garnet brugt til prøven mangler, eller en del af opskriften ikke kan læses, skal du ikke regne, men spørge mig om det, der mangler. Gæt ikke.
- Stop ikke, fordi en etiket er "ukendt". Søg på garnets navn efter vægt og løbelængde for ét nøgle hos producenten eller en butik. Brug kun værdier, du faktisk har fundet; gæt ikke, og brug ikke værdier fra et garn med et lignende navn.
- Tjek først løbelængde ÷ vægt for hver etiket, både dem jeg har skrevet, og dem du har fundet. Strikkegarn har normalt 1–20 m pr. gram. Mere end 50 m eller højst 0,1 m pr. gram betyder, at tallene er forkerte. Regn ikke med dem, men bed mig tjekke etikettens vægt og løbelængde.
- Hvis det kun er prøvens antal masker og pinde, der er ukendt, skal du ikke spørge, men beregne dem ud fra prøvens bredde og højde og min strikkefasthed. Er bredde og højde også ukendt, så spørg mig.
- Hvis der står, at målet måske kun er en del af prøven, så spørg mig først, om det er hele prøven. Regner man med en del, bliver garnmængden alt for stor.
- Hvis jeg har skrevet størrelsen som et mål, og det er uklart, om det er kropsmål eller færdigt mål, så spørg mig.
- Hvis min strikkefasthed er målt i en anden tilstand end opskriftens (vasket, blokket osv.), så skriv under "Tjek dette", at det færdige mål kan blive anderledes.
- Hvis prøvens mønster er et andet end opskriftens hovedmønster, bruger hver maske en anden mængde garn. Skriv under "Tjek dette", at resultatet kan være forkert. Er mønstret "ukendt", så gå ud fra glatstrik ved strik og fastmasker ved hækling.

[Sådan regner du]
1. Del arbejdet op i alle dele, f.eks. ryg, forstykke, 2 ærmer, rib, halskant, knapkant, lommer. Gang dele, der laves to gange, med 2.
2. Del hver del op i afsnit, hvor maskeantallet ændrer sig, og beregn for hvert afsnit "gennemsnitligt antal masker × pinde = antal masker".
   - Ved jævne udtagninger eller indtagninger er gennemsnittet (første maskeantal + sidste maskeantal) ÷ 2.
   - Ved rundstrik tæller én omgang som én pind. Ved vendepinde tælles kun de masker, der faktisk strikkes.
   - Hvor der står en længde ("strik til arbejdet måler ... cm"), beregnes pindene ud fra min strikkefasthed: længde ÷ 10 × pinde pr. 10 cm.
   - Hvis et mønster eller farvestrik strikker en maske flere gange, skal de masker lægges til.
3. Læg alle afsnit sammen til det anslåede samlede antal masker.
4. Beregn den nødvendige vægt for hvert garn.
   - Vægt pr. 1.000 masker = garn brugt til prøven ÷ (prøvens masker × pinde) × 1.000
   - Nødvendig vægt = vægt pr. 1.000 masker × samlet antal masker ÷ 1.000 × (1 + ekstra ÷ 100), rundet op til 1 g
   - Når garner holdes sammen, er hvert garn med i hver maske. Beregn hvert garn for sig med alle masker, og gang ikke med antallet af tråde igen.
   - Tråde, der holdes sammen, bruger næsten samme længde. Hvis vægtene fra prøven, omregnet til længde og divideret med antal tråde, afviger mere end 20 % fra hinanden, er det en vejefejl. Garnet med den største vægt (g) i prøven har den mindste fejl, så tilpas de andre garner til dets længde, beregn vægtene igen, og giv kun de tal. Afviger de mere end 3 gange, er det ikke en vejefejl, men en forkert etiket eller vægt. Beregn ikke; fortæl mig, hvilket tal der ser forkert ud, og spørg.
   - Ved farvestrik beregnes hver farve for sig: vægt pr. 1.000 masker ud fra prøvens masker i farven, ganget med opskriftens masker i farven. Kender du ikke prøvens masker pr. farve, så spørg mig.
   - Angiv altid også den nødvendige længde (m) for hvert garn: nødvendig vægt × etikettens længde ÷ etikettens vægt, rundet op til 1 m.
   - Hvis du ikke kan finde etiketten til et garn, der holdes sammen med andre, så tag længden af én tråd af et garn med kendt længde og gang den med antallet af tråde af dette garn. Står der ikke noget antal, er det 1 tråd.
   - Kan længden stadig ikke beregnes, så skriv "etiket mangler" i kolonnen med længde.
5. Kontrollér summer og produkter med kode, hvis du kan køre den; ellers regn dem efter en gang til.

[Kontrol]
- Hvis opskriften angiver garnforbruget til min størrelse, så sammenlign det med mit resultat uden ekstra. Sammenlign længder (m), hvis begge kendes, ellers vægte. For garner, der holdes sammen, sammenlignes længden af én tråd på begge sider.
- Er mit resultat mere end dobbelt så stort eller under halvt så stort som opskriftens, så angiv ikke garnforbruget. Find ud af, hvilket tal der ser forkert ud (størrelse, prøvens mål, garnvægt eller etiket), og spørg mig.
- Beregn det færdige mål, hvis jeg strikker opskriftens maskeantal med min strikkefasthed. Bredde = masker ÷ masker pr. 10 cm × 10. For højden bruges opskriftens mål, hvor der står cm; hvor der står pinde, bruges pinde ÷ pinde pr. 10 cm × 10.

[Sådan svarer du]
Lav alle beregninger og kontrollen, men vis ikke mellemregningerne. Giv kun de fire punkter nedenfor, kort. Ingen hilsen, ingen andre tabeller, ingen ekstra forklaringer.
1. Nødvendigt garn: én tabel. Garn | Nødvendig vægt (g) | Nødvendig længde (m). Tilføj kun kolonnen "Mangler (g)", hvis jeg har skrevet, hvor meget jeg har af et garn. Ét tal pr. garn, og lad aldrig længden stå tom. For garner, hvor du har søgt etiketten, skrives én linje under tabellen: "Fundet etiket: garnnavn, vægt g, længde m, kilde". For garner med "etiket mangler" beder du mig i én linje om etikettens vægt og længde.
2. Værdier til Strikkeprøver: anslået samlet antal masker (  ), ekstra (  ) %
3. Færdigt mål med min strikkefasthed: én tabel. Del | Opskrift | Min strikkefasthed. Brug brystvidde, hel længde og ærmelængde (bredde og højde, hvis det ikke er tøj). Skriv nedenunder i én enkel linje, hvor meget større eller mindre det bliver end opskriften. Afviger bredden mere end 5 %, så nævn også den størrelse i samme opskrift, der kommer tættest på det, jeg ønsker, og dens brystvidde med min strikkefasthed.
4. Tjek dette: højst 3 punkter, ét pr. linje, det vigtigste først, og kun det, der kan ændre resultatet meget. Afviger resultatet mere end 20 % fra opskriftens garnforbrug, skal det altid med. Er der ikke noget, så skriv "Intet".
Skriv til allersidst kun "Sig til, hvis du vil se beregningstabellen." Hvis jeg beder om den, så vis Del | Gennemsnitligt antal masker | Pinde | Antal dele | Antal masker | Sted i opskriften.
Svar på enkelt dansk.`,
 },
 nb:{
  stages:{"세탁 전":"før vask","세탁 후 완전 건조":"vasket og helt tørr","블로킹 후 완전 건조":"blokket og helt tørr"},
  unknown:"ukjent",stageUnknown:"prøvens tilstand er ukjent",
  info:(v,u)=>`Regn ut hvor mange gram og hvor mange meter garn jeg trenger til den vedlagte oppskriften i min størrelse.

[Mine opplysninger]
- Størrelse: ${v.size||"(skriv her)"}
- Endringer (lengde, ermer osv.): ${v.change||"ingen"}
- Mønster i prøvelappen min: ${v.stitch||u}
- Hele prøvelappen min: ${or(v.stitches,u)} masker × ${or(v.rows,u)} pinner, bredde ${or(v.width,u," cm")} × høyde ${or(v.height,u," cm")}${v.partial?" (hentet fra en måling, så det er kanskje bare en del av prøvelappen)":""}
- Strikkefastheten min (10 × 10 cm, ${v.stage}): ${or(v.gaugeStitches,u)} masker × ${or(v.gaugeRows,u)} pinner`,
  yarn:(y,u)=>`- Garn ${y.number}${y.name}: brukt til prøvelappen ${or(y.used,u," g")}${y.plies?` (alle ${y.plies} tråder til sammen)`:""}, etikett ${y.label??u}, mengde jeg har ${or(y.have,u," g")}`,
  held:"- Garnene holdes sammen. Jeg strikket alle garnene over som én tråd. Det er ikke fargestrikk.",
  colorwork:"- Det er fargestrikk. Jeg byttet mellom garnene over fra maske til maske.",
  heavier:(swatch,total)=>`- Den ferdige prøvelappen veier ${swatch} g, men garnet som er brukt, veier bare ${total} g til sammen. Jeg kan ha veid feil.`,
  roughYarn:"Garn",roughJoin:"; ",
  rough:ranges=>`- Garnet er kanskje bare veid i hele gram. Da ligger det faktiske forbruket i prøvelappen her: ${ranges}. Skriv i første linje av "Sjekk dette" fra hvor mange til hvor mange gram behovet for hvert garn kan variere på grunn av det. For garn som holdes sammen, brukes feilen for garnet med størst vekt i prøvelappen. Legg til at resultatet blir presist hvis jeg veier på nytt med 0,1 g nøyaktighet.`,
  margin:n=>`- Ekstra: ${n} %`,
  body:`[Før du begynner]
- Finn størrelsen min i oppskriften, og sjekk først hvilket tall i tallrekkene som hører til den.
- Hvis størrelsen, strikkefastheten eller vekten av garnet brukt til prøvelappen mangler, eller en del av oppskriften ikke kan leses, skal du ikke regne, men spørre meg om det som mangler. Ikke gjett.
- Ikke stopp fordi en etikett er "ukjent". Søk på garnnavnet etter vekt og løpelengde for ett nøste hos produsenten eller en butikk. Bruk bare verdier du faktisk har funnet; ikke gjett, og ikke bruk verdier fra et garn med lignende navn.
- Sjekk først løpelengde ÷ vekt for hver etikett, både de jeg har skrevet og de du har funnet. Strikkegarn har vanligvis 1–20 m per gram. Mer enn 50 m eller høyst 0,1 m per gram betyr at tallene er feil. Ikke regn med dem, men be meg sjekke vekten og løpelengden på etiketten.
- Hvis det bare er antall masker og pinner i prøvelappen som er ukjent, skal du ikke spørre, men regne dem ut fra bredden og høyden på prøvelappen og strikkefastheten min. Er bredde og høyde også ukjent, spør meg.
- Hvis det står at målet kanskje bare er en del av prøvelappen, spør meg først om det gjelder hele. Regner man med en del, blir garnmengden altfor stor.
- Hvis jeg har skrevet størrelsen som et mål, og det er uklart om det er kroppsmål eller ferdig mål, spør meg.
- Hvis strikkefastheten min er målt i en annen tilstand enn oppskriftens (vasket, blokket osv.), skriv under "Sjekk dette" at det ferdige målet kan bli annerledes.
- Hvis mønsteret i prøvelappen er et annet enn hovedmønsteret i oppskriften, bruker hver maske en annen mengde garn. Skriv under "Sjekk dette" at resultatet kan bli feil. Er mønsteret "ukjent", gå ut fra glattstrikk ved strikking og fastmasker ved hekling.

[Slik regner du]
1. Del arbeidet inn i alle delene, f.eks. bakstykke, forstykke, 2 ermer, vrangbord, halskant, knappekant, lommer. Gang deler som lages to ganger, med 2.
2. Del hver del inn i partier der maskeantallet endrer seg, og regn ut for hvert parti "gjennomsnittlig antall masker × pinner = antall masker".
   - Ved jevne økninger eller fellinger er gjennomsnittet (første maskeantall + siste maskeantall) ÷ 2.
   - Ved rundstrikk teller én omgang som én pinne. Ved vendepinner teller du bare maskene som faktisk strikkes.
   - Der det står en lengde ("strikk til arbeidet måler ... cm"), regner du ut pinnene fra strikkefastheten min: lengde ÷ 10 × pinner per 10 cm.
   - Hvis et mønster eller fargestrikk strikker en maske flere ganger, legger du til de maskene.
3. Legg sammen alle partiene til anslått totalt antall masker.
4. Regn ut nødvendig vekt for hvert garn.
   - Vekt per 1 000 masker = garn brukt til prøvelappen ÷ (masker × pinner i prøvelappen) × 1 000
   - Nødvendig vekt = vekt per 1 000 masker × totalt antall masker ÷ 1 000 × (1 + ekstra ÷ 100), rundet opp til 1 g
   - Når garn holdes sammen, er hvert garn med i hver maske. Regn ut hvert garn for seg med alle maskene, og ikke gang med antall tråder en gang til.
   - Tråder som holdes sammen, bruker nesten samme lengde. Hvis vektene fra prøvelappen, regnet om til lengde og delt på antall tråder, avviker mer enn 20 % fra hverandre, er det en veiefeil. Garnet med størst vekt (g) i prøvelappen har minst feil, så tilpass de andre garnene til lengden på det, regn ut vektene på nytt, og oppgi bare de tallene. Avviker de mer enn 3 ganger, er det ikke en veiefeil, men feil etikett eller vekt. Ikke regn; fortell meg hvilket tall som ser feil ut, og spør.
   - Ved fargestrikk regner du ut hver farge for seg: vekt per 1 000 masker ut fra maskene i fargen i prøvelappen, ganget med maskene i fargen i oppskriften. Vet du ikke antall masker per farge i prøvelappen, spør meg.
   - Oppgi alltid nødvendig lengde (m) for hvert garn også: nødvendig vekt × lengde på etiketten ÷ vekt på etiketten, rundet opp til 1 m.
   - Hvis du ikke finner etiketten til et garn som holdes sammen med andre, tar du lengden av én tråd av et garn med kjent lengde og ganger den med antall tråder av dette garnet. Står det ikke noe antall, er det 1 tråd.
   - Hvis lengden fortsatt ikke kan regnes ut, skriver du "etikett mangler" i lengdekolonnen.
5. Kontroller summer og produkter med kode hvis du kan kjøre det; ellers regner du dem ut en gang til.

[Kontroll]
- Hvis oppskriften oppgir garnforbruket for størrelsen min, sammenlign det med resultatet uten ekstra. Sammenlign lengder (m) hvis begge er kjent, ellers vekter. For garn som holdes sammen, sammenlignes lengden på én tråd på begge sider.
- Er resultatet mitt mer enn dobbelt så stort eller under halvparten så stort som oppskriftens, skal du ikke oppgi garnforbruket. Finn ut hvilket tall som ser feil ut (størrelse, prøvelappens mål, garnvekt eller etikett), og spør meg.
- Regn ut det ferdige målet hvis jeg strikker maskeantallet i oppskriften med strikkefastheten min. Bredde = masker ÷ masker per 10 cm × 10. For høyden bruker du oppskriftens mål der det står cm; der det står pinner, bruker du pinner ÷ pinner per 10 cm × 10.

[Slik svarer du]
Gjør alle beregningene og kontrollen, men ikke vis mellomregningene. Oppgi bare de fire punktene under, kort. Ingen hilsen, ingen andre tabeller, ingen ekstra forklaringer.
1. Nødvendig garn: én tabell. Garn | Nødvendig vekt (g) | Nødvendig lengde (m). Ta bare med kolonnen "Mangler (g)" hvis jeg har skrevet hvor mye jeg har av et garn. Ett tall per garn, og la aldri lengden stå tom. For garn der du har søkt opp etiketten, skriver du én linje under tabellen: "Funnet etikett: garnnavn, vekt g, lengde m, kilde". For garn med "etikett mangler" ber du meg på én linje om vekt og lengde fra etiketten.
2. Verdier til Strikkeprøver: anslått totalt antall masker (  ), ekstra (  ) %
3. Ferdig mål med strikkefastheten min: én tabell. Del | Oppskrift | Min strikkefasthet. Bruk brystvidde, hel lengde og ermelengde (bredde og høyde hvis det ikke er et plagg). Skriv under på én enkel linje hvor mye større eller mindre det blir enn oppskriften. Avviker bredden mer enn 5 %, nevn også størrelsen i samme oppskrift som kommer nærmest det jeg ønsker, og brystvidden dens med strikkefastheten min.
4. Sjekk dette: høyst 3 punkter, ett per linje, det viktigste først, og bare det som kan endre resultatet mye. Avviker resultatet mer enn 20 % fra garnforbruket i oppskriften, skal det alltid med. Er det ingenting, skriv "Ingenting".
Skriv helt til slutt bare "Si fra hvis du vil se beregningstabellen." Hvis jeg ber om den, vis Del | Gjennomsnittlig antall masker | Pinner | Antall deler | Antall masker | Sted i oppskriften.
Svar på enkelt norsk (bokmål).`,
 },
 fi:{
  stages:{"세탁 전":"ennen pesua","세탁 후 완전 건조":"pesty ja täysin kuiva","블로킹 후 완전 건조":"pingotettu ja täysin kuiva"},
  unknown:"ei tiedossa",stageUnknown:"tilkun tila mitattaessa ei tiedossa",
  info:(v,u)=>`Laske, montako grammaa ja montako metriä lankaa tarvitsen liitteenä olevaan ohjeeseen valitsemassani koossa.

[Omat tietoni]
- Koko: ${v.size||"(kirjoita tähän)"}
- Muutokset (pituus, hihat jne.): ${v.change||"ei ole"}
- Mallitilkkuni neulepinta: ${v.stitch||u}
- Koko mallitilkkuni: silmukoita ${or(v.stitches,u)} × kerroksia ${or(v.rows,u)}, leveys ${or(v.width,u," cm")} × korkeus ${or(v.height,u," cm")}${v.partial?" (otettu mittauksesta, joten se voi olla vain osa tilkusta)":""}
- Neuletiheyteni (10 × 10 cm, ${v.stage}): silmukoita ${or(v.gaugeStitches,u)} × kerroksia ${or(v.gaugeRows,u)}`,
  yarn:(y,u)=>`- Lanka ${y.number}${y.name}: tilkkuun kulunut paino ${or(y.used,u," g")}${y.plies?` (kaikki ${y.plies} säiettä yhteensä)`:""}, vyöte ${y.label??u}, lankaa minulla on ${or(y.have,u," g")}`,
  held:"- Langat neulotaan yhdessä. Neuloin kaikki yllä olevat langat yhtenä lankana. Kyseessä ei ole kirjoneule.",
  colorwork:"- Kyseessä on kirjoneule. Vaihdoin yllä olevia lankoja silmukoittain.",
  heavier:(swatch,total)=>`- Valmis tilkku painaa ${swatch} g, mutta käytetyt langat painavat yhteensä vain ${total} g. Olen ehkä punninnut väärin.`,
  roughYarn:"Lanka",roughJoin:"; ",
  rough:ranges=>`- Lankojen painot on ehkä punnittu vain kokonaisina grammoina. Silloin tilkkuun todella kulunut määrä on tällä välillä: ${ranges}. Kerro kohdan "Tarkista" ensimmäisellä rivillä jokaisesta langasta, mistä mihin grammamäärään tarve voi tämän takia vaihdella. Käytä yhdessä neulottavissa langoissa sen langan virhettä, jonka paino tilkussa on suurin. Lisää, että punnitus 0,1 g:n tarkkuudella tekee tuloksesta tarkan.`,
  margin:n=>`- Varaa: ${n} %`,
  body:`[Ennen kuin aloitat]
- Etsi kokoni ohjeesta ja tarkista ensin, monesko luku lukusarjoista kuuluu siihen.
- Jos koko, neuletiheys tai tilkkuun kuluneen langan paino puuttuu tai jotakin ohjeen kohtaa ei voi lukea, älä laske, vaan kysy minulta puuttuvat tiedot. Älä arvaa.
- Älä keskeytä, vaikka vyötteen tiedot olisivat "ei tiedossa". Hae langan nimellä yhden kerän paino ja pituus valmistajalta tai kaupasta. Käytä vain arvoja, jotka todella löysit; älä arvaa äläkä käytä samannimisen toisen langan arvoja.
- Tarkista jokaisesta vyötteestä ensin pituus ÷ paino, olipa tieto minulta tai haettu. Neulelangassa on yleensä 1–20 m grammassa. Yli 50 m tai enintään 0,1 m grammassa tarkoittaa, että tiedot ovat väärin. Älä laske niillä, vaan pyydä minua tarkistamaan vyötteen paino ja pituus.
- Jos vain tilkun silmukka- ja kerrosmäärä puuttuvat, älä kysy, vaan laske ne tilkun leveydestä ja korkeudesta sekä neuletiheydestäni. Jos leveys ja korkeuskin puuttuvat, kysy minulta.
- Jos mitan kerrotaan voivan olla vain osa tilkusta, kysy ensin, onko se koko tilkun mitta. Osasta laskettuna lankaa tulee aivan liikaa.
- Jos annoin koon mittana eikä ole selvää, onko se vartalon vai valmiin työn mitta, kysy minulta.
- Jos neuletiheyteni on mitattu eri tilassa kuin ohjeen tiheys (pestynä, pingotettuna jne.), kerro kohdassa "Tarkista", että valmis koko voi poiketa.
- Jos tilkun neulepinta on eri kuin ohjeen pääasiallinen pinta, silmukoihin kuluu eri määrä lankaa. Kerro kohdassa "Tarkista", että tulos voi poiketa. Jos neulepinta on "ei tiedossa", oleta neuleessa sileä neule ja virkkauksessa kiinteät silmukat.

[Laskutapa]
1. Erittele kaikki osat, esim. takakappale, etukappale, 2 hihaa, joustinneule, pääntie, nappilista, taskut. Kerro kahdella osat, jotka tehdään kahdesti.
2. Jaa jokainen osa jaksoihin, joissa silmukkamäärä muuttuu, ja laske jokaiselle "keskimääräinen silmukkamäärä × kerrokset = silmukoiden määrä".
   - Kun lisäykset tai kavennukset ovat tasaisia, keskiarvo on (ensimmäinen silmukkamäärä + viimeinen silmukkamäärä) ÷ 2.
   - Suljettuna neuleena yksi kierros on yksi kerros. Lyhennetyissä kerroksissa laske vain todella neulotut silmukat.
   - Jos ohjeessa on pituus ("neulo, kunnes työn pituus on ... cm"), laske kerrokset tiheydestäni: pituus ÷ 10 × kerrokset 10 cm:llä.
   - Jos mallineuleessa tai kirjoneuleessa sama silmukka neulotaan useasti, lisää nämä silmukat.
3. Laske kaikki jaksot yhteen arvioiduksi silmukoiden kokonaismääräksi.
4. Laske jokaisen langan tarvittava paino.
   - Paino 1 000 silmukkaa kohti = tilkkuun kulunut lanka ÷ (tilkun silmukat × kerrokset) × 1 000
   - Tarvittava paino = paino 1 000 silmukkaa kohti × silmukoiden kokonaismäärä ÷ 1 000 × (1 + vara ÷ 100), pyöristettynä ylös 1 g:n tarkkuuteen
   - Kun langat neulotaan yhdessä, jokainen lanka on jokaisessa silmukassa. Laske jokainen lanka erikseen koko silmukkamäärällä äläkä kerro uudelleen säikeiden määrällä.
   - Yhdessä neulottuja lankoja kuluu pituudeltaan lähes yhtä paljon. Jos tilkun painot pituudeksi muutettuina ja säikeiden määrällä jaettuina poikkeavat toisistaan yli 20 %, kyse on punnitusvirheestä. Langassa, jonka paino (g) tilkussa on suurin, virhe on pienin. Sovita muut langat sen pituuteen, laske painot uudelleen ja ilmoita vain ne. Jos ero on yli kolminkertainen, kyse ei ole punnitusvirheestä vaan väärästä vyötteestä tai painosta. Älä laske, vaan kerro, mikä arvo näyttää väärältä, ja kysy.
   - Laske kirjoneuleessa jokainen väri erikseen: paino 1 000 silmukkaa kohti tilkun kyseisen värin silmukoista kertaa ohjeen kyseisen värin silmukat. Jos et tiedä tilkun silmukoita väreittäin, kysy minulta.
   - Ilmoita aina jokaisesta langasta myös tarvittava pituus (m): tarvittava paino × vyötteen pituus ÷ vyötteen paino, pyöristettynä ylös 1 m:n tarkkuuteen.
   - Jos et löydä yhdessä neulottavan langan vyötteen tietoja, ota pituudeltaan tunnetun langan yhden säikeen pituus ja kerro se tämän langan säikeiden määrällä. Jos määrää ei ole annettu, säikeitä on 1.
   - Jos pituutta ei silti voi laskea, kirjoita pituussarakkeeseen "vyöte tarvitaan".
5. Tarkista summat ja tulot koodilla, jos voit ajaa sitä; muuten laske ne toiseen kertaan.

[Tarkistus]
- Jos ohjeessa on langanmenekki koossani, vertaa sitä tulokseeni ilman varaa. Vertaa pituuksia (m), jos molemmat tiedetään, muuten painoja. Vertaa yhdessä neulottavissa langoissa kummallakin puolella yhden säikeen pituutta.
- Jos tulokseni on yli kaksinkertainen tai alle puolet ohjeen määrästä, älä ilmoita tarvittavaa lankaa. Selvitä, mikä arvo näyttää väärältä (koko, tilkun mitat, langan paino vai vyöte), ja kysy minulta.
- Laske valmis koko, jos neulon ohjeen silmukkamäärät omalla tiheydelläni. Leveys = silmukat ÷ silmukat 10 cm:llä × 10. Korkeudessa senttimetreinä annetut kohdat ovat ohjeen mukaiset; kerroksina annetuissa käytä kerrokset ÷ kerrokset 10 cm:llä × 10.

[Vastauksen muoto]
Tee kaikki laskelmat ja tarkistus, mutta älä näytä välivaiheita. Vastaa vain alla olevat neljä kohtaa lyhyesti. Ei tervehdystä, muita taulukoita eikä lisäselityksiä.
1. Tarvittava lanka: yksi taulukko. Lanka | Tarvittava paino (g) | Tarvittava pituus (m). Lisää sarake "Puuttuu (g)" vain, jos kerroin, paljonko jotakin lankaa minulla on. Yksi luku lankaa kohti, äläkä koskaan jätä pituutta tyhjäksi. Jos hait langan vyötteen tiedot, kirjoita taulukon alle yksi rivi: "Löydetty vyöte: langan nimi, paino g, pituus m, lähde". Jos langalla lukee "vyöte tarvitaan", pyydä minulta yhdellä rivillä vyötteen paino ja pituus.
2. Arvot Mallitilkut-sivulle: arvioitu silmukoiden kokonaismäärä (  ), vara (  ) %
3. Valmis koko tiheydelläni: yksi taulukko. Kohta | Ohje | Oma tiheyteni. Käytä rinnanympärystä, kokopituutta ja hihan pituutta (leveys ja korkeus, jos työ ei ole vaate). Kerro alla yhdellä selkeällä rivillä, paljonko suurempi tai pienempi työstä tulee kuin ohjeessa. Jos leveys poikkeaa yli 5 %, kerro myös saman ohjeen koko, joka on lähimpänä toivomaani, ja sen rinnanympärys tiheydelläni.
4. Tarkista: enintään 3 kohtaa, yksi rivillä, tärkein ensin, ja vain asiat, jotka voivat muuttaa tulosta paljon. Jos tulos poikkeaa ohjeen langanmenekistä yli 20 %, mainitse se aina. Jos mitään ei ole, kirjoita "Ei mitään".
Kirjoita aivan loppuun vain "Kerro, jos haluat nähdä laskentataulukon." Jos pyydän sitä, näytä Osa | Keskimääräinen silmukkamäärä | Kerrokset | Kappaleita | Silmukoiden määrä | Kohta ohjeessa.
Vastaa selkeällä suomella.`,
 },
};

export const promptLanguages=Object.keys(languages);

/** 값은 gaugebook.js가 계산해 넘긴다. stage는 저장된 한국어 상태이거나 사용자가 직접 적은 글이다. */
export function localizedPrompt(locale,values){
 const l=languages[locale],u=l.unknown,stage=values.stage===null?l.stageUnknown:l.stages[values.stage]??values.stage;
 return [
  l.info({...values,stage},u),
  ...values.yarns.map(y=>l.yarn({...y,name:y.name?` (${y.name})`:""},u)),
  ...(values.yarns.length>1?[values.colorwork?l.colorwork:l.held]:[]),
  ...(values.heavier?[l.heavier(values.heavier.swatch,values.heavier.total)]:[]),
  ...(values.rough.length?[l.rough(values.rough.map(y=>`${l.roughYarn} ${y.number}: ${y.low}–${y.high} g`).join(l.roughJoin))]:[]),
  l.margin(values.margin),
 ].join("\n")+"\n\n"+l.body;
}
