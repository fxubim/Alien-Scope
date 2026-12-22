// Tema luas. `w`: kata utuh. `p`: potongan kata (minimal 4 huruf), juga cocok di tengah nama yang disambung.
export const THEMES = [
  { key: "natal", label: "Natal dan tahun baru", w: ["xmas", "elf", "noel", "nye", "2027"], p: ["christmas", "santa", "grinch", "reindeer", "rudolph", "snowman", "jingle", "newyear", "krampus", "xmas"] },
  { key: "politik", label: "Politik AS", w: ["maga", "gop", "potus", "ice", "fed", "tariff", "usa"], p: ["trump", "melania", "barron", "vance", "biden", "whitehouse", "president", "congress", "senate", "epstein", "america", "election", "democrat", "republican", "newsom", "powell"] },
  { key: "elon", label: "Elon dan X", w: ["elon", "musk", "grok", "xai", "doge"], p: ["elonmusk", "tesla", "spacex", "starship", "neuralink", "optimus", "cybertruck", "xpayment", "xmoney"] },
  { key: "ai", label: "AI dan agen", w: ["ai", "agi", "gpt", "llm", "agent", "agents", "agentic", "bot", "claude", "gemini", "mcp", "robot", "robots", "neural", "compute"], p: ["openai", "chatgpt", "anthropic", "deepseek", "nvidia", "artificial", "intelligence", "humanoid", "robotic"] },
  { key: "anjing", label: "Anjing", w: ["dog", "dogs", "pup", "pug", "wif", "inu", "doggo", "corgi"], p: ["shiba", "puppy", "doggy", "dogwif", "husky", "poodle", "bulldog", "retriever", "chihuahua"] },
  { key: "kucing", label: "Kucing", w: ["cat", "cats", "neko", "meow", "kitty", "popcat", "mew"], p: ["kitten", "catwif", "garfield", "feline"] },
  { key: "kodok", label: "Kodok dan Pepe", w: ["frog", "toad", "pepe", "apu", "brett"], p: ["pepe", "froggy"] },
  { key: "hewan", label: "Hewan lain", w: ["ape", "bear", "bull", "fish", "whale", "shark", "duck", "goat", "cow", "pig", "rat", "bird", "owl", "fox", "wolf", "lion", "tiger", "panda", "bee", "ant", "crab", "seal", "hippo", "moo", "deng", "chimp", "otter", "sloth", "bunny", "horse", "snake", "spider"], p: ["monkey", "gorilla", "penguin", "pengu", "hamster", "squirrel", "capybara", "raccoon", "rabbit", "panther", "elephant", "chicken", "dolphin", "polarbear", "axolotl"] },
  { key: "internet", label: "Meme internet", w: ["chad", "wojak", "sigma", "rizz", "aura", "based", "gigachad", "goon", "npc", "gm", "ngmi", "wagmi", "jeet", "cope", "fart", "poop", "bonk"], p: ["skibidi", "brainrot", "tralalero", "wojak", "gigachad", "trencher", "fartcoin", "tiktok", "tungtung", "rugpull"] },
  { key: "keuangan", label: "Keuangan dan pembayaran", w: ["pay", "bank", "cash", "gold", "silver", "usd", "stock", "stocks", "etf", "ipo", "rwa", "btc", "eth", "dollar", "money", "fund", "yield", "swap", "perp", "perps", "dex"], p: ["payment", "bitcoin", "ethereum", "treasury", "nasdaq", "wallstreet", "blackrock", "robinhood", "coinbase", "polymarket", "kalshi", "stablecoin", "finance", "capital"] },
  { key: "angkasa", label: "Luar angkasa dan alien", w: ["ufo", "uap", "moon", "mars", "nasa", "alien", "aliens", "space", "comet", "rocket", "orbit"], p: ["astronaut", "galaxy", "asteroid", "extraterrestrial"] },
  { key: "game", label: "Game", w: ["gta", "game", "games", "gaming", "xbox", "steam", "arcade", "quest"], p: ["roblox", "minecraft", "fortnite", "pokemon", "nintendo", "playstation", "gamer", "rockstar"] },
  { key: "anime", label: "Anime dan kartun", w: ["anime", "waifu", "goku", "naruto", "luffy", "otaku", "chibi"], p: ["pikachu", "spongebob", "simpson", "labubu", "hellokitty", "disney", "mickey", "ghibli"] },
  { key: "olahraga", label: "Olahraga", w: ["fifa", "nba", "nfl", "ufc", "goal", "messi", "ronaldo", "wwe"], p: ["football", "soccer", "worldcup", "basketball", "olympic", "superbowl"] },
  { key: "agama", label: "Agama dan kepercayaan", w: ["god", "jesus", "christ", "pope", "angel", "bible", "church", "faith", "holy", "devil", "satan", "buddha"], p: ["christian", "prayer", "blessing", "nativity"] },
  { key: "makanan", label: "Makanan", w: ["pizza", "burger", "taco", "banana", "egg", "milk", "coffee", "cookie", "bread", "cheese", "beer", "ramen", "sushi"], p: ["cookie", "chocolate", "mcdonald", "sandwich", "gingerbread", "hotdog"] },
  { key: "sains", label: "Sains dan teknologi", w: ["quantum", "dna", "bio", "desci", "science", "chip", "chips", "lab", "labs", "cpu", "gpu", "energy", "fusion"], p: ["quantum", "nuclear", "biotech", "longevity", "peptide"] },
  { key: "asia", label: "Aksara Tionghoa, Jepang, Korea", w: [], p: [], script: /[぀-ヿ㐀-鿿가-힯]/ },
];

// Kata yang terlalu umum untuk menjadi narasi.
export const STOP = new Set(
  ("the and for with you your are was this that from not but all our who what when how why can will just get got has have had his her him she they them its it's out off into over " +
    "coin coins token tokens meme memes memecoin crypto sol solana pump pumpfun fun official real new old first last best only one two dao inc llc ltd com xyz app web www http https " +
    "test ttest testing donotbuy buy sell not dont don't ticker launch launched project community world life time day days today year good bad big small little baby mini mega super ultra based wrapped " +
    "coming soon more most very much many man men guy wif hat cto v2 v3 network protocol finance labs lab go going now next like love back make made let lets take ever never every everyone everything nothing something " +
    "chain onchain block blockchain digital global united mr mrs dr sir king queen lord master high low top up down million billion trillion 100x 1000x " +
    "yang dan ini itu di ke dari untuk los las del que por una con der die das und").split(/\s+/),
);
