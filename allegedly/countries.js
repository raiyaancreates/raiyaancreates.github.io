// every country, then whatever else people call it (or the people in it)
const COUNTRIES = Object.fromEntries(`
AFG Afghanistan,afghan,afghani
AGO Angola,angolan
ALB Albania,albanian
AND Andorra,andorran
ARE United Arab Emirates,uae,emirati,emirates,dubai,abu dhabi
ARG Argentina,argentine,argentinian,argentinean
ARM Armenia,armenian
ATG Antigua and Barbuda,antiguan,barbudan,antiguan barbudan
AUS Australia,australian,aussie,oz
AUT Austria,austrian
AZE Azerbaijan,azerbaijani,azeri
BDI Burundi,burundian
BEL Belgium,belgian
BEN Benin,beninese
BFA Burkina Faso,burkinabe
BGD Bangladesh,bangladeshi,bengali,bangla,bd,deshi
BGR Bulgaria,bulgarian
BHR Bahrain,bahraini
BHS Bahamas,bahamian
BIH Bosnia and Herzegovina,bosnian,herzegovinian,bosnian herzegovinian,bih
BLR Belarus,belarusian
BLZ Belize,belizean
BOL Bolivia,bolivian
BRA Brazil,brazilian,brasil
BRB Barbados,barbadian,bajan
BRN Brunei,bruneian
BTN Bhutan,bhutanese
BWA Botswana,motswana,batswana,botswanan
CAF Central African Republic,central african,car
CAN Canada,canadian
CHE Switzerland,swiss
CHL Chile,chilean
CHN China,chinese,prc
CIV Ivory Coast,ivorian,cote d ivoire
CMR Cameroon,cameroonian
COD DR Congo,drc,democratic republic of the congo,democratic republic of congo
COG Congo,congolese,republic of the congo,congo brazzaville
COL Colombia,colombian,columbia
COM Comoros,comoran,comorian
CPV Cape Verde,cape verdean,cabo verde
CRI Costa Rica,costa rican,tico
CUB Cuba,cuban
CYP Cyprus,cypriot
CZE Czechia,czech,czech republic
DEU Germany,german,deutschland
DJI Djibouti,djiboutian
DMA Dominica
DNK Denmark,danish,dane
DOM Dominican Republic,dominican
DZA Algeria,algerian
ECU Ecuador,ecuadorian,ecuadorean
EGY Egypt,egyptian
ERI Eritrea,eritrean
ESP Spain,spanish,spaniard,espana
EST Estonia,estonian
ETH Ethiopia,ethiopian
FIN Finland,finnish,finn
FJI Fiji,fijian
FRA France,french
FSM Micronesia,micronesian
GAB Gabon,gabonese
GBR United Kingdom,uk,british,brit,britain,great britain,england,english,scotland,scottish,wales,welsh,northern ireland
GEO Georgia,georgian
GHA Ghana,ghanaian
GIN Guinea,guinean
GMB Gambia,gambian
GNB Guinea-Bissau,guinea bissauan,bissau guinean
GNQ Equatorial Guinea,equatorial guinean,equatoguinean
GRC Greece,greek
GRD Grenada,grenadian
GRL Greenland,greenlander,greenlandic
GTM Guatemala,guatemalan
GUY Guyana,guyanese
HKG Hong Kong,hong konger,hongkonger,hk
HND Honduras,honduran
HRV Croatia,croatian,croat
HTI Haiti,haitian
HUN Hungary,hungarian
IDN Indonesia,indonesian
IND India,indian,desi
IRL Ireland,irish
IRN Iran,iranian,persian,persia
IRQ Iraq,iraqi
ISL Iceland,icelandic,icelander
ISR Israel,israeli
ITA Italy,italian,italia
JAM Jamaica,jamaican
JOR Jordan,jordanian
JPN Japan,japanese
KAZ Kazakhstan,kazakhstani,kazakh
KEN Kenya,kenyan
KGZ Kyrgyzstan,kyrgyz,kirghiz,kyrgyzstani
KHM Cambodia,cambodian,khmer
KIR Kiribati,i kiribati
KNA Saint Kitts and Nevis,kittitian,nevisian,kittitian or nevisian,st kitts
KOR South Korea,south korean,korea,korean
KWT Kuwait,kuwaiti
LAO Laos,laotian,lao
LBN Lebanon,lebanese
LBR Liberia,liberian
LBY Libya,libyan
LCA Saint Lucia,saint lucian,st lucia
LIE Liechtenstein,liechtensteiner
LKA Sri Lanka,sri lankan
LSO Lesotho,mosotho,basotho
LTU Lithuania,lithuanian
LUX Luxembourg,luxembourger,luxembourgish
LVA Latvia,latvian
MAR Morocco,moroccan
MCO Monaco,monegasque
MDA Moldova,moldovan
MDG Madagascar,malagasy
MDV Maldives,maldivian,maldivan
MEX Mexico,mexican
MHL Marshall Islands,marshallese
MKD North Macedonia,macedonian,macedonia
MLI Mali,malian
MLT Malta,maltese
MMR Myanmar,burmese,burma
MNE Montenegro,montenegrin
MNG Mongolia,mongolian,mongol
MOZ Mozambique,mozambican
MRT Mauritania,mauritanian
MUS Mauritius,mauritian
MWI Malawi,malawian
MYS Malaysia,malaysian
NAM Namibia,namibian
NER Niger,nigerien
NGA Nigeria,nigerian,naija
NIC Nicaragua,nicaraguan
NLD Netherlands,dutch,holland,the netherlands
NOR Norway,norwegian
NPL Nepal,nepalese,nepali
NRU Nauru,nauruan
NZL New Zealand,new zealander,kiwi,nz
OMN Oman,omani
PAK Pakistan,pakistani
PAN Panama,panamanian
PER Peru,peruvian
PHL Philippines,filipino,filipina,pinoy,philippine
PLW Palau,palauan
PNG Papua New Guinea,papua new guinean,papuan,png
POL Poland,polish,pole
PRI Puerto Rico,puerto rican,boricua
PRK North Korea,north korean,dprk
PRT Portugal,portuguese
PRY Paraguay,paraguayan
PSE Palestine,palestinian
QAT Qatar,qatari
ROU Romania,romanian
RUS Russia,russian
RWA Rwanda,rwandan
SAU Saudi Arabia,saudi,saudi arabian,ksa
SDN Sudan,sudanese
SEN Senegal,senegalese
SGP Singapore,singaporean
SLB Solomon Islands,solomon islander
SLE Sierra Leone,sierra leonean
SLV El Salvador,salvadoran,salvadorian
SMR San Marino,sammarinese
SOM Somalia,somali
SRB Serbia,serbian,serb
SSD South Sudan,south sudanese
STP Sao Tome and Principe,sao tomean
SUR Suriname,surinamese,surinamer
SVK Slovakia,slovak,slovakian
SVN Slovenia,slovene,slovenian
SWE Sweden,swedish,swede
SWZ Eswatini,swazi,swaziland
SYC Seychelles,seychellois
SYR Syria,syrian
TCD Chad,chadian
TGO Togo,togolese
THA Thailand,thai
TJK Tajikistan,tajik,tadzhik,tajikistani
TKM Turkmenistan,turkmen
TLS East Timor,east timorese,timor leste,timorese
TON Tonga,tongan
TTO Trinidad and Tobago,trinidadian,trini,tobagonian
TUN Tunisia,tunisian
TUR Turkey,turkish,turk,turkiye
TUV Tuvalu,tuvaluan
TWN Taiwan,taiwanese
TZA Tanzania,tanzanian
UGA Uganda,ugandan
UKR Ukraine,ukrainian
URY Uruguay,uruguayan
USA United States,american,america,usa,us,united states of america,murica
UZB Uzbekistan,uzbek,uzbekistani
VAT Vatican City,vatican,the pope
VCT Saint Vincent and the Grenadines,saint vincentian,vincentian,st vincent
VEN Venezuela,venezuelan
VNM Vietnam,vietnamese
VUT Vanuatu,ni vanuatu
WSM Samoa,samoan
XKX Kosovo,kosovar,kosovan
YEM Yemen,yemeni
ZAF South Africa,south african,mzansi
ZMB Zambia,zambian
ZWE Zimbabwe,zimbabwean,zim
`.trim().split('\n').map(line => [line.slice(0, 3), line.slice(4).split(',')]));

// the rounds with no data behind them. everyone not listed gets 10.
const VIBES = [
    { id: 'v-brainrot', q: 'are responsible for the brainrot', v: 'ITA100 IDN95 USA88 BRA70 RUS60 JPN55 PHL50 GBR45 IND45 ROU35 ESP35', why: 'italy got the name. tung tung tung sahur is indonesian.' },
    { id: 'v-aura', q: 'were born with infinite aura', v: 'IDN100 JPN92 KOR84 MNG82 NOR75 BRA74 JAM80 SEN72 NZL70 GEO68 ISL66 BTN65 ETH62 ITA60 EGY58 FRA50', why: 'one indonesian kid danced on a racing boat and that was that.' },
    { id: 'v-67', q: 'say six seven for no reason', v: 'USA100 CAN85 GBR76 AUS72 IRL62 NZL60 PHL50 DEU42 NLD40', why: 'it came out of american basketball edits and no teacher has recovered.' },
    { id: 'v-ice', q: 'want more ice in that', v: 'USA100 CAN75 MEX62 THA60 PHL66 PRI70 AUS35 JPN45 SAU40', why: 'the cup is ice. the drink is a rumour.' },
    { id: 'v-clap', q: 'clap when the plane lands', v: 'ITA88 POL90 DOM100 PRI97 BRA82 COL84 RUS80 LBN76 ISR78 PRT70 ROU74 ESP65 SRB66 GRC68 CUB80 ALB78 BGR70 MAR60 EGY58 PHL62 MEX60', why: 'the pilot can\'t hear you.' },
    { id: 'v-queue', q: 'would queue without knowing why', v: 'GBR100 JPN90 SGP88 IRL62 HKG70 CAN65 KOR60 AUS55 SWE66 FIN60 TWN64', why: 'if there\'s a line, there must be a reason.' },
    { id: 'v-sorry', q: 'would apologise to a chair', v: 'CAN100 GBR94 JPN90 IRL76 NZL66 KOR45 SWE45 PHL40', why: 'ontario had to pass a law saying sorry isn\'t a confession.' },
    { id: 'v-late', q: 'think 10pm is dinner time', v: 'ESP100 ARG96 GRC82 PRT72 URY80 LBN68 EGY70 ITA64 CHL62 MAR60 TUN55 BGD62 PAK60 IND58 TUR50 SAU66 KWT64', why: 'the kitchen opens at nine.' },
    { id: 'v-feed', q: "won't let you leave until you're full", v: 'GEO100 ITA95 LBN96 BGD95 GRC92 PAK92 IND91 SYR94 PSE94 TUR92 IRN93 NGA84 MEX88 PHL90 ARM92 IRQ90 JOR92 EGY90 SRB84 POL82 AFG88 MAR88 ETH82 ALB88 UZB90 PRT78 VNM76 CHN78 SEN85 GHA80 ROU78 COL74 PER74', why: 'saying you already ate changes nothing.' },
    { id: 'v-omw', q: 'text "on my way" from the shower', v: 'BRA96 NGA100 JAM92 BGD90 IND86 PAK87 MEX88 PHL93 EGY85 GHA92 LBN86 COL85 KEN84 ESP70 PRI84 MAR80 GRC70 TTO88 PER80 VEN84 DOM86', why: 'five minutes is a feeling.' },
    { id: 'v-shoes', q: 'would die if you wore shoes inside', v: 'JPN100 KOR97 SWE88 NOR88 FIN90 CAN80 TUR90 BGD85 IND82 VNM85 THA86 POL74 EST80 DNK72 ISL80 RUS82 UKR80 CHN80 TWN88 MYS88 IDN84 PAK76 IRN84 BIH85 SRB76 CZE80 KAZ82 HUN70 LTU76 LVA76 PHL60', why: 'the slippers by the door are not a suggestion.' },
    { id: 'v-labubu', q: 'have a labubu on every bag', v: 'CHN97 THA100 SGP86 MYS82 HKG90 VNM78 PHL78 IDN76 TWN76 KOR66 USA66 GBR60 FRA52 AUS52 NLD30 JPN50', why: 'lisa from blackpink posted hers and thailand never came back.' },
    { id: 'v-noworries', q: 'say "no worries" during a disaster', v: 'AUS100 NZL96 JAM80 ZAF60 FJI80 KEN75 THA66 IRL62 TZA74 CRI72', why: 'the house is on fire. she\'ll be right.' },
    { id: 'v-jollof', q: 'would end a friendship over jollof', v: 'NGA100 GHA100 SEN96 GMB88 SLE82 LBR80 CMR72 CIV60 TGO66 BEN64', why: 'nigeria and ghana both get 100 because i want to live.' },
    { id: 'v-talk', q: 'think small talk is a crime', v: 'FIN100 EST92 SWE84 NOR82 LVA84 DEU74 LTU72 RUS72 DNK66 CHE62 ISL55 JPN55 POL55 CZE64 AUT55', why: 'finland had two metre distancing before it was a rule.' },
    { id: 'v-skin', q: 'have a ten step skincare routine', v: 'KOR100 JPN84 TWN72 CHN74 THA72 HKG66 SGP62 VNM62 FRA58 USA55 PHL58 BRA52', why: 'step six is another toner.' },
    { id: 'v-mate', q: 'carry a thermos everywhere', v: 'URY100 ARG94 PRY92 SYR60 CHN72 BRA58 LBN48 RUS42 CHL40', why: 'uruguayans have evolved a third arm for the mate flask.' },
    { id: 'v-order', q: 'will judge your coffee order', v: 'ITA100 AUS92 NZL80 FRA64 PRT68 ETH82 TUR74 GRC70 COL66 BIH74 AUT66 SWE50 CUB66 VNM68 ESP56', why: 'ask for a cappuccino after lunch and see what happens.' },
    { id: 'v-bags', q: 'own a bag full of bags', v: '', all: true, why: 'trick question. everybody does. free points.' },
    { id: 'v-vicks', q: 'cure everything with vicks', v: 'MEX100 IND88 BGD86 PHL92 NGA84 PAK82 COL84 GTM86 SLV86 HND84 GHA78 DOM86 PRI86 PER78 VEN80 LKA76 USA50 GBR45 AUS42', why: 'broken leg? vicks. heartbreak? vicks.' },
];
