/**
 * Larpmaxxer – wahre, kuriose Fakten mit einer Lücke.
 *
 * q:     Satz mit ___ als Lücke
 * a:     die Wahrheit (so wird sie angezeigt)
 * alts:  weitere Schreibweisen, die als „zu nah an der Wahrheit“ gelten
 * lies:  drei Köder-Larps von Meister Larp (füllen auf, wenn wenige mitspielen, und für „Larp für mich“)
 * why:   kurze Erklärung für die Auflösung
 */
export type FactCategory = 'tiere' | 'geschichte' | 'mittelalter' | 'popkultur' | 'welt';

export interface LarpFact {
  id: string;
  cat: FactCategory;
  q: string;
  a: string;
  alts?: string[];
  lies: [string, string, string];
  why: string;
}

export const CATEGORY_LABELS: Record<FactCategory, { label: string; emoji: string }> = {
  tiere: { label: 'Tiere', emoji: '🦦' },
  geschichte: { label: 'Geschichte', emoji: '📜' },
  mittelalter: { label: 'Mittelalter', emoji: '🗡️' },
  popkultur: { label: 'Internet & Popkultur', emoji: '📱' },
  welt: { label: 'Wissenschaft & Welt', emoji: '🌍' },
};

export const FACTS: LarpFact[] = [
  // ------------------------------------------------------------------ Tiere
  { id: 't1', cat: 'tiere', q: 'Wombats machen ___ Kot.', a: 'würfelförmigen', alts: ['würfel', 'würfelförmig', 'eckigen', 'quadratischen'], lies: ['leuchtenden', 'herzförmigen', 'geruchlosen'], why: 'Ihr Darm formt die Würfel – so rollen sie nicht weg und markieren besser ihr Revier.' },
  { id: 't2', cat: 'tiere', q: 'Oktopusse haben ___ Herzen.', a: 'drei', alts: ['3'], lies: ['neun', 'gar keine', 'acht'], why: 'Zwei pumpen Blut durch die Kiemen, eins durch den Körper. Ihr Blut ist übrigens blau.' },
  { id: 't3', cat: 'tiere', q: 'Seeotter halten sich beim Schlafen an den ___, damit sie nicht wegtreiben.', a: 'Händen', alts: ['Pfoten', 'Hand', 'Pfote'], lies: ['Schwänzen', 'Barthaaren', 'Ohren'], why: 'Sie treiben auf dem Rücken und halten Pfötchen – oder wickeln sich in Seetang.' },
  { id: 't4', cat: 'tiere', q: 'Bei Seepferdchen werden die ___ schwanger.', a: 'Männchen', alts: ['Männer', 'Väter', 'männlichen'], lies: ['Grosseltern', 'Jüngsten', 'Erstgeborenen'], why: 'Das Weibchen legt die Eier in eine Bruttasche des Männchens.' },
  { id: 't5', cat: 'tiere', q: 'Flamingos sind rosa wegen ___.', a: 'ihres Futters', alts: ['futter', 'essen', 'krebstiere', 'algen', 'nahrung', 'krebse'], lies: ['eines Sonnenbrands', 'ihres Blutdrucks', 'der Paarungszeit'], why: 'Farbstoffe aus Algen und Krebstierchen färben die Federn. Ohne sie werden Flamingos blass.' },
  { id: 't6', cat: 'tiere', q: 'Ein Strauss hat Augen, die grösser sind als sein ___.', a: 'Gehirn', alts: ['hirn'], lies: ['Herz', 'Schnabel', 'Magen'], why: 'Jedes Auge ist etwa so gross wie ein Billardball.' },
  { id: 't7', cat: 'tiere', q: 'Koalas haben ___, die denen von Menschen zum Verwechseln ähnlich sind.', a: 'Fingerabdrücke', alts: ['fingerabdruck'], lies: ['Zahnspangen', 'Bauchnabel', 'Schlafzyklen'], why: 'Selbst unter dem Mikroskop sind sie kaum von unseren zu unterscheiden.' },
  { id: 't8', cat: 'tiere', q: 'Pinguine machen ihren Partnern einen „Antrag“ mit einem ___.', a: 'Kieselstein', alts: ['stein', 'kiesel', 'steinchen'], lies: ['Fisch', 'Tanz', 'Federbüschel'], why: 'Eselspinguine suchen den schönsten Stein und legen ihn ihrem Schwarm vor die Füsse.' },
  { id: 't9', cat: 'tiere', q: 'Haie gibt es schon länger als ___.', a: 'Bäume', alts: ['baum'], lies: ['Sand', 'den Mond', 'Wasser'], why: 'Haie: rund 450 Millionen Jahre. Bäume: etwa 385 Millionen Jahre.' },
  { id: 't10', cat: 'tiere', q: 'Faultiere können länger die Luft anhalten als ___.', a: 'Delfine', alts: ['delfin', 'delphine', 'delphin'], lies: ['Pinguine', 'Frösche', 'Krokodile'], why: 'Bis zu 40 Minuten – sie verlangsamen dafür ihren Herzschlag.' },
  { id: 't11', cat: 'tiere', q: 'Schnabeltiere leuchten unter UV-Licht ___.', a: 'grün', alts: ['blaugrün', 'türkis', 'grünlich'], lies: ['pink', 'regenbogenfarben', 'golden'], why: 'Ihr Fell fluoresziert – entdeckt erst 2020.' },
  { id: 't12', cat: 'tiere', q: 'Auf Englisch heisst eine Gruppe Krähen „a ___ of crows“.', a: 'murder', alts: ['mord'], lies: ['drama', 'riot', 'squad'], why: 'Ein alter Jagd-Ausdruck aus dem Mittelalter.' },
  { id: 't13', cat: 'tiere', q: 'Auf Englisch heisst eine Gruppe Flamingos „a ___ of flamingos“.', a: 'flamboyance', alts: ['flamboyant'], lies: ['fashion show', 'pinkness', 'diva'], why: 'Passend zum Auftritt.' },
  { id: 't14', cat: 'tiere', q: 'Ein Hai hat im ganzen Körper keine einzigen ___.', a: 'Knochen', alts: ['knochen'], lies: ['Muskeln', 'Schuppen', 'Blutgefässe'], why: 'Sein Skelett besteht aus Knorpel – wie unsere Nase.' },
  { id: 't15', cat: 'tiere', q: 'In der Schweiz ist es verboten, nur ein einzelnes ___ zu halten.', a: 'Meerschweinchen', alts: ['meerschwein'], lies: ['Goldfisch-Weibchen', 'Huhn', 'Alpaka'], why: 'Sie sind Rudeltiere – also mindestens zwei. Es gibt sogar Meerschweinchen zum Mieten.' },
  { id: 't16', cat: 'tiere', q: 'Ein Kamel speichert in seinem Höcker ___.', a: 'Fett', alts: ['fettgewebe'], lies: ['Wasser', 'Milch', 'Sand'], why: 'Kein Wasser! Das Fett dient als Energiereserve.' },
  { id: 't17', cat: 'tiere', q: 'Kängurus können nicht ___ hüpfen.', a: 'rückwärts', alts: ['nach hinten'], lies: ['im Regen', 'bergab', 'alleine'], why: 'Schwanz und Beinbau verhindern es – deshalb sind sie im australischen Wappen.' },

  // ------------------------------------------------------------------ Geschichte
  { id: 'g1', cat: 'geschichte', q: 'Kleopatra lebte zeitlich näher an der ___ als am Bau der Cheops-Pyramide.', a: 'Mondlandung', alts: ['mond landung', 'erfindung des iphones'], lies: ['Erfindung der Pizza', 'französischen Revolution', 'Gründung von Rom'], why: 'Die Pyramide war zu ihrer Zeit schon rund 2500 Jahre alt.' },
  { id: 'g2', cat: 'geschichte', q: 'Der kürzeste Krieg der Geschichte dauerte etwa ___ Minuten.', a: '38', alts: ['achtunddreissig', '40', '45'], lies: ['4', '12', '90'], why: 'Grossbritannien gegen Sansibar, 1896. Danach war Schluss.' },
  { id: 'g3', cat: 'geschichte', q: 'Die Universität Oxford ist älter als das Reich der ___.', a: 'Azteken', alts: ['aztec', 'azteke'], lies: ['Wikinger', 'Römer', 'Pharaonen'], why: 'In Oxford wurde ab 1096 gelehrt, Tenochtitlan wurde erst 1325 gegründet.' },
  { id: 'g4', cat: 'geschichte', q: 'Ketchup wurde in den 1830er-Jahren als ___ verkauft.', a: 'Medizin', alts: ['medikament', 'heilmittel', 'arznei'], lies: ['Haarfärbemittel', 'Tinte', 'Schuhcreme'], why: 'Tomaten-Pillen gegen Verdauungsprobleme – kein Witz.' },
  { id: 'g5', cat: 'geschichte', q: 'Nintendo stellte bei seiner Gründung 1889 ___ her.', a: 'Spielkarten', alts: ['karten', 'kartenspiele'], lies: ['Regenschirme', 'Reiskocher', 'Kinderwagen'], why: 'Hanafuda-Karten. Später versuchte sich Nintendo u. a. mit Taxis und Instant-Reis, bevor es Videospiele wurden.' },
  { id: 'g6', cat: 'geschichte', q: 'Im alten Rom benutzte man ___ als Mundwasser.', a: 'Urin', alts: ['pipi', 'harn', 'pisse'], lies: ['Wein', 'Olivenöl', 'Eselsmilch'], why: 'Wegen des Ammoniaks. Es gab sogar eine Steuer auf gesammelten Urin.' },
  { id: 'g7', cat: 'geschichte', q: 'Bevor es Radiergummis gab, radierte man mit ___.', a: 'Brot', alts: ['brotkrumen', 'brotkrume'], lies: ['Käse', 'Seife', 'Wachs'], why: 'Feuchtes Brot – der Radiergummi kam erst um 1770.' },
  { id: 'g8', cat: 'geschichte', q: 'Die erste Fanta wurde in ___ erfunden.', a: 'Deutschland', alts: ['essen'], lies: ['Italien', 'Brasilien', 'Spanien'], why: '1940, weil kein Cola-Sirup mehr aus den USA geliefert wurde.' },
  { id: 'g9', cat: 'geschichte', q: '1897 wollte man im US-Bundesstaat Indiana die Zahl Pi per ___ festlegen.', a: 'Gesetz', alts: ['gesetzt', 'gesetzesentwurf', 'abstimmung'], lies: ['Münzwurf', 'Volksfest', 'Lotterie'], why: 'Das „Indiana Pi Bill“ – ein Mathematiker stoppte es gerade noch rechtzeitig.' },
  { id: 'g10', cat: 'geschichte', q: '14 Jahre vor dem Untergang der Titanic erschien ein Roman über das Schiff „___“, das an einem Eisberg sinkt.', a: 'Titan', alts: ['the titan'], lies: ['Poseidon', 'Kolossus', 'Atlantis'], why: 'Morgan Robertson, „Futility“ (1898). Auch dort gab es zu wenig Rettungsboote.' },
  { id: 'g11', cat: 'geschichte', q: 'Die Freiheitsstatue war ursprünglich ___.', a: 'kupferbraun', alts: ['kupfer', 'braun', 'kupferfarben', 'rotbraun', 'rötlich'], lies: ['schneeweiss', 'vergoldet', 'schwarz'], why: 'Grün wurde sie erst durch die Patina – innerhalb von rund 20 Jahren.' },
  { id: 'g12', cat: 'geschichte', q: 'Der Eiffelturm war ursprünglich als ___ Bauwerk geplant.', a: 'vorübergehendes', alts: ['temporäres', 'vorübergehend', 'temporär', 'befristetes'], lies: ['unterirdisches', 'schwimmendes', 'hölzernes'], why: 'Er sollte nach 20 Jahren abgerissen werden – gerettet hat ihn die Funktechnik.' },
  { id: 'g13', cat: 'geschichte', q: 'Der Teddybär ist nach US-Präsident ___ benannt.', a: 'Theodore Roosevelt', alts: ['roosevelt', 'teddy roosevelt', 'theodore'], lies: ['Abraham Lincoln', 'George Washington', 'Thomas Jefferson'], why: 'Er weigerte sich 1902 auf einer Jagd, einen angebundenen Bären zu erschiessen.' },
  { id: 'g14', cat: 'geschichte', q: 'Laut einer berühmten Anekdote wurde Napoleon einmal von hunderten ___ angegriffen.', a: 'Kaninchen', alts: ['hasen', 'kaninchen', 'karnickel'], lies: ['Gänsen', 'Tauben', 'Ziegen'], why: 'Für eine Jagd ausgesetzte Zahm-Kaninchen hielten ihn für den Futtermann.' },

  // ------------------------------------------------------------------ Mittelalter
  { id: 'm1', cat: 'mittelalter', q: 'Im Mittelalter wurden in Europa auch ___ vor Gericht gestellt.', a: 'Tiere', alts: ['schweine', 'tier', 'ratten', 'insekten'], lies: ['Leichen', 'Statuen', 'Bäume'], why: 'Schweine, Ratten und sogar Insekten bekamen Prozesse – teils mit eigenem Anwalt.' },
  { id: 'm2', cat: 'mittelalter', q: 'Wikinger trugen an ihren Helmen keine ___.', a: 'Hörner', alts: ['horn', 'hoerner'], lies: ['Federn', 'Visiere', 'Nasenschutz'], why: 'Die Hörner sind eine Erfindung aus Opern-Kostümen des 19. Jahrhunderts.' },
  { id: 'm3', cat: 'mittelalter', q: 'Die Toilette einer Burg, die aus der Mauer ragte, hiess ___.', a: 'Aborterker', alts: ['abort', 'abtritt', 'erker'], lies: ['Thronkammer', 'Ritterloch', 'Falltürchen'], why: 'Ein kleiner Erker – alles fiel einfach die Burgmauer hinunter.' },
  { id: 'm4', cat: 'mittelalter', q: 'Schnabelschuhe waren zeitweise so lang, dass man die Spitzen mit einer ___ am Bein festband.', a: 'Kette', alts: ['ketten', 'kettchen', 'schnur'], lies: ['Glocke', 'Feder', 'Schleife aus Haar'], why: 'Je länger die Spitze, desto höher der Stand. Es gab sogar Gesetze zur maximalen Länge.' },
  { id: 'm5', cat: 'mittelalter', q: 'Heinrich VIII. hatte einen eigenen Diener nur für ___.', a: 'den Toilettengang', alts: ['toilette', 'klo', 'toilettengang', 'po abwischen', 'hintern'], lies: ['sein Lieblingspferd', 'das Kämmen seines Barts', 'das Vorkosten von Kuchen'], why: 'Der „Groom of the Stool“ war ein angesehener Posten mit viel Macht.' },
  { id: 'm6', cat: 'mittelalter', q: 'Das Nationaltier von Schottland ist das ___.', a: 'Einhorn', alts: ['unicorn'], lies: ['Hochlandrind', 'Loch-Ness-Monster', 'Schaf'], why: 'Schon im Mittelalter prangte es auf dem königlichen Wappen.' },
  { id: 'm7', cat: 'mittelalter', q: 'Der Name „Bluetooth“ stammt von einem dänischen ___.', a: 'König', alts: ['koenig', 'wikingerkönig', 'harald'], lies: ['Zahnarzt', 'Seefahrer', 'Hofnarren'], why: 'Harald Blauzahn einte im 10. Jahrhundert Dänemark und Norwegen – wie Bluetooth Geräte.' },

  // ------------------------------------------------------------------ Internet & Popkultur
  { id: 'p1', cat: 'popkultur', q: 'LARP steht ursprünglich für ___.', a: 'Live Action Role Playing', alts: ['live action roleplaying', 'live action role play', 'live-action-role-playing', 'live action rollenspiel'], lies: ['Lässig Angeben, Rumposen, Peinlich sein', 'Loot And Raid Party', 'Lautes Auftreten Revolutionärer Personen'], why: 'Rollenspiel in echten Kostümen. Als Slang heisst „larpen“: so tun, als wäre man etwas, das man nicht ist.' },
  { id: 'p2', cat: 'popkultur', q: 'Das Jugendwort des Jahres 2024 war „___“.', a: 'Aura', alts: ['aura'], lies: ['Sigma', 'Rizz', 'Bodenlos'], why: 'Wer cool ist, hat Aura. Wer peinlich ist: minus 1000 Aura.' },
  { id: 'p3', cat: 'popkultur', q: 'Das Jugendwort des Jahres 2021 war „___“.', a: 'cringe', alts: ['cringe'], lies: ['lost', 'sheesh', 'wild'], why: 'Fremdschämen in einem Wort.' },
  { id: 'p4', cat: 'popkultur', q: 'Das Oxford-Wort des Jahres 2024 war „___“.', a: 'Brain Rot', alts: ['brainrot', 'brain rot'], lies: ['Delulu', 'Skibidi', 'Main Character'], why: 'Geistiger Verfall durch zu viel Scrollen.' },
  { id: 'p5', cat: 'popkultur', q: 'Das Oxford-Wort des Jahres 2023 war „___“.', a: 'Rizz', alts: ['rizz'], lies: ['Slay', 'Situationship', 'Mid'], why: 'Kurz für Charisma – vor allem beim Flirten.' },
  { id: 'p6', cat: 'popkultur', q: 'Sigma ist eigentlich der ___ Buchstabe des griechischen Alphabets.', a: '18.', alts: ['18', 'achtzehnte', '18te'], lies: ['letzte', '7.', '24.'], why: 'Σ σ ς – lange bevor es ein Meme war.' },
  { id: 'p7', cat: 'popkultur', q: 'NPC steht für ___.', a: 'Non-Player Character', alts: ['non player character', 'nicht-spieler-charakter', 'non-playable character', 'non playable character', 'nichtspielercharakter'], lies: ['Normal Person Club', 'No Personality Confirmed', 'Neben-Protagonist-Charakter'], why: 'Figuren im Spiel, die niemand steuert. Im Slang: Leute ohne eigene Meinung.' },
  { id: 'p8', cat: 'popkultur', q: 'Der Hund im „Doge“-Meme ist ein ___.', a: 'Shiba Inu', alts: ['shiba', 'shibainu'], lies: ['Corgi', 'Akita', 'Pomeranian'], why: 'Sie hiess Kabosu und wurde 18 Jahre alt.' },
  { id: 'p9', cat: 'popkultur', q: '„Never Gonna Give You Up“ – das Lied hinter jedem Rickroll – erschien im Jahr ___.', a: '1987', alts: ['87'], lies: ['1991', '1983', '1979'], why: 'Rick Astley, 1987. Das Video hat inzwischen über eine Milliarde Aufrufe.' },
  { id: 'p10', cat: 'popkultur', q: 'Das allererste YouTube-Video „Me at the zoo“ zeigt einen Mann vor ___.', a: 'Elefanten', alts: ['elefant', 'elefantengehege'], lies: ['Pinguinen', 'Giraffen', 'Lamas'], why: 'Er sagt, die hätten „really, really, really long trunks“.' },
  { id: 'p11', cat: 'popkultur', q: 'Super Mario hiess ursprünglich „___“.', a: 'Jumpman', alts: ['jump man', 'mr video'], lies: ['Plumber Joe', 'Mister Moustache', 'Luigi'], why: 'So hiess er 1981 in Donkey Kong.' },
  { id: 'p12', cat: 'popkultur', q: 'Pac-Man sollte ursprünglich „___“ heissen.', a: 'Puck-Man', alts: ['puckman', 'puck man', 'pakkuman'], lies: ['Chomp-Man', 'Pizza-Man', 'Gobble'], why: 'In den USA hatte man Angst, dass jemand das P zu einem F umkritzelt.' },
  { id: 'p13', cat: 'popkultur', q: 'Der Creeper in Minecraft entstand aus einem missglückten Modell eines ___.', a: 'Schweins', alts: ['schwein', 'schweines'], lies: ['Kaktus', 'Hundes', 'Zombies'], why: 'Notch vertauschte Länge und Höhe – heraus kam der Creeper.' },
  { id: 'p14', cat: 'popkultur', q: 'Darth Vader sagt nie „Luke, ich bin dein Vater“, sondern „___, ich bin dein Vater“.', a: 'Nein', alts: ['no'], lies: ['Junge', 'Hör zu', 'Sohn'], why: 'Einer der berühmtesten falsch erinnerten Filmsätze.' },
  { id: 'p15', cat: 'popkultur', q: 'Sherlock Holmes sagt „Elementar, mein lieber Watson“ in den Original-Büchern ___.', a: 'nie', alts: ['niemals', 'kein einziges mal', 'gar nicht', 'nicht'], lies: ['in jedem Fall', 'genau einmal', 'nur im letzten Buch'], why: 'Der Satz stammt aus späteren Filmen und Theaterstücken.' },
  { id: 'p16', cat: 'popkultur', q: 'Shakespeares „Hamlet“ wurde komplett auf ___ übersetzt.', a: 'Klingonisch', alts: ['klingonen', 'klingon'], lies: ['Elbisch', 'Emoji', 'Morsecode'], why: '„The Klingon Hamlet“ – laut Star Trek ist es sowieso ein Klingonen-Stück.' },
  { id: 'p17', cat: 'popkultur', q: 'Die Stimme von Mickey Mouse war mit der Stimme von ___ verheiratet.', a: 'Minnie Mouse', alts: ['minnie', 'minnie maus', 'minni maus'], lies: ['Donald Duck', 'Goofy', 'Daisy Duck'], why: 'Wayne Allwine und Russi Taylor – auch im echten Leben ein Paar.' },
  { id: 'p18', cat: 'popkultur', q: 'Das Zeichen # heisst offiziell ___.', a: 'Oktothorp', alts: ['octothorpe', 'oktothorpe', 'octothorp'], lies: ['Gitterling', 'Quadrantil', 'Hashkreuz'], why: 'Der Name wurde in den 1960ern bei Bell Labs erfunden.' },
  { id: 'p19', cat: 'popkultur', q: 'Der Erfinder der Pringles-Dose wurde in einer ___ begraben.', a: 'Pringles-Dose', alts: ['pringlesdose', 'pringles dose', 'chipsdose', 'pringles'], lies: ['Chips-Tüte', 'Senftube', 'Kaffeedose'], why: 'Fredric Baur wünschte es sich so – seine Familie kaufte dafür extra eine Dose.' },
  { id: 'p20', cat: 'popkultur', q: 'Gemessen an der Stückzahl ist LEGO der grösste ___-Hersteller der Welt.', a: 'Reifen', alts: ['reifen', 'autoreifen'], lies: ['Lenkrad', 'Perücken', 'Schwerter'], why: 'Hunderte Millionen kleine Reifen pro Jahr.' },
  { id: 'p21', cat: 'popkultur', q: 'Ein Zauberwürfel lässt sich aus jeder Stellung in höchstens ___ Zügen lösen.', a: '20', alts: ['zwanzig'], lies: ['54', '42', '9'], why: 'Die „Zahl Gottes“ – bewiesen 2010 mit sehr viel Rechenzeit.' },
  { id: 'p22', cat: 'popkultur', q: 'Die Mona Lisa hat keine ___.', a: 'Augenbrauen', alts: ['augenbraue', 'brauen'], lies: ['Ohrringe', 'Schuhe', 'Signatur'], why: 'Vermutlich wurden sie beim Restaurieren entfernt – oder waren nie da.' },

  // ------------------------------------------------------------------ Wissenschaft & Welt
  { id: 'w1', cat: 'welt', q: 'Ein Tag auf der Venus dauert länger als ein ___ auf der Venus.', a: 'Jahr', alts: ['venusjahr'], lies: ['Monat', 'Sonnenuntergang', 'Wochenende'], why: 'Eine Drehung dauert 243 Erdtage, eine Runde um die Sonne nur 225.' },
  { id: 'w2', cat: 'welt', q: 'Bananen sind ein kleines bisschen ___.', a: 'radioaktiv', alts: ['radioaktiv', 'strahlend'], lies: ['magnetisch', 'giftig', 'elektrisch'], why: 'Wegen des Kaliums. Für Gefahr müsste man Millionen auf einmal essen.' },
  { id: 'w3', cat: 'welt', q: 'Honig kann praktisch nie ___.', a: 'verderben', alts: ['verdirbt', 'schlecht werden', 'ablaufen', 'schimmeln', 'vergammeln'], lies: ['gefrieren', 'kochen', 'brennen'], why: 'In ägyptischen Gräbern fand man über 3000 Jahre alten, essbaren Honig.' },
  { id: 'w4', cat: 'welt', q: 'Ein Erwachsener hat weniger ___ als ein Baby.', a: 'Knochen', alts: ['knochen'], lies: ['Haare', 'Zähne im Kiefer', 'Hautschichten'], why: 'Babys haben rund 300 Knochen, viele wachsen später zusammen. Am Ende sind es 206.' },
  { id: 'w5', cat: 'welt', q: 'Erdnüsse sind botanisch gesehen keine Nüsse, sondern ___.', a: 'Hülsenfrüchte', alts: ['hülsenfrucht', 'bohnen', 'leguminosen'], lies: ['Wurzeln', 'Samen von Gräsern', 'Pilze'], why: 'Sie sind mit Erbsen und Bohnen verwandt.' },
  { id: 'w6', cat: 'welt', q: 'Botanisch ist die Erdbeere keine Beere – die ___ aber schon.', a: 'Banane', alts: ['bananen'], lies: ['Kirsche', 'Himbeere', 'Mandel'], why: 'Auch Gurken und Kürbisse sind botanisch Beeren.' },
  { id: 'w7', cat: 'welt', q: 'Russland ist flächenmässig grösser als der Zwergplanet ___.', a: 'Pluto', alts: ['pluto'], lies: ['Ceres', 'Eris', 'Merkur'], why: 'Russland: rund 17,1 Millionen km². Plutos ganze Oberfläche: etwa 16,7 Millionen km².' },
  { id: 'w8', cat: 'welt', q: 'Das Wort „Roboter“ kommt aus dem Tschechischen und bedeutete ursprünglich ___.', a: 'Zwangsarbeit', alts: ['fronarbeit', 'frondienst', 'arbeit', 'sklavenarbeit'], lies: ['Blechmann', 'Gehorsamer Diener', 'Uhrwerk'], why: 'Von „robota“ – erfunden für ein Theaterstück 1920.' },
  { id: 'w9', cat: 'welt', q: 'Ein Blitz ist etwa ___-mal heisser als die Oberfläche der Sonne.', a: 'fünf', alts: ['5', 'fünf mal'], lies: ['zwei', 'hundert', 'zehn'], why: 'Rund 30 000 °C gegenüber etwa 5 500 °C.' },
  { id: 'w10', cat: 'welt', q: 'Die Farbe Orange wurde nach der ___ benannt.', a: 'Frucht', alts: ['orange', 'orangenfrucht', 'apfelsine'], lies: ['Stadt Oranienburg', 'Abendsonne', 'Königsfamilie Oranien'], why: 'Vorher sagte man im Englischen einfach „gelb-rot“.' },
  { id: 'w11', cat: 'welt', q: 'In der Antarktis gibt es einen Wasserfall, der aussieht wie ___.', a: 'Blut', alts: ['blutig', 'blutrot'], lies: ['Schokolade', 'Milch', 'Glitzer'], why: 'Eisenhaltiges Salzwasser rostet an der Luft – die „Blood Falls“.' },
  { id: 'w12', cat: 'welt', q: 'Der rote Farbstoff Karmin wird aus ___ gewonnen.', a: 'Schildläusen', alts: ['läusen', 'läuse', 'schildlaus', 'insekten', 'cochenille', 'lause'], lies: ['Rote Bete', 'Rosenblättern', 'Rost'], why: 'Getrocknete Cochenille-Läuse – auch in manchen Süssigkeiten.' },
  { id: 'w13', cat: 'welt', q: 'In Oulu, Finnland, findet jedes Jahr die Weltmeisterschaft im ___ statt.', a: 'Luftgitarrespielen', alts: ['luftgitarre', 'luft gitarre', 'luftgitarre spielen', 'air guitar'], lies: ['Saunasitzen', 'Gummistiefelweitwurf', 'Handyweitwurf'], why: 'Seit 1996. (Handyweitwurf gibt es in Finnland übrigens auch!)' },
  { id: 'w14', cat: 'welt', q: 'In Sonkajärvi, Finnland, gibt es die Weltmeisterschaft im ___.', a: 'Frauentragen', alts: ['frau tragen', 'ehefrauentragen', 'frauen tragen', 'wife carrying'], lies: ['Schlammfussball', 'Rentierschlittenfahren', 'Bärenrufen'], why: 'Der Preis: das Gewicht der getragenen Person in Bier.' },
  { id: 'w15', cat: 'welt', q: 'Ein Lichtjahr misst keine Zeit, sondern eine ___.', a: 'Entfernung', alts: ['strecke', 'länge', 'distanz', 'weite', 'weg'], lies: ['Helligkeit', 'Geschwindigkeit', 'Energiemenge'], why: 'Die Strecke, die Licht in einem Jahr zurücklegt: knapp 9,5 Billionen Kilometer.' },
  { id: 'w16', cat: 'welt', q: 'Der Eiffelturm wird im Sommer bis zu 15 Zentimeter ___.', a: 'höher', alts: ['grösser', 'länger', 'hoeher'], lies: ['schiefer', 'leichter', 'dunkler'], why: 'Das Eisen dehnt sich in der Hitze aus.' },
];

/** Fakten der gewählten Kategorien */
export function factsFor(cats: FactCategory[]): LarpFact[] {
  const set = new Set(cats);
  const list = FACTS.filter((f) => set.has(f.cat));
  return list.length ? list : FACTS;
}
