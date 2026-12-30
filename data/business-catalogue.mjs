const split = (items) => items.map((entry) => {
  const separator = entry.indexOf("|");
  return separator < 0 ? { name: entry.trim() } : { name: entry.slice(0, separator).trim(), tamilName: entry.slice(separator + 1).trim() };
});

const definitions = [
  { id: "fragrant-flowers", name: "Fragrant Flowers", tamilName: "வாசனை பூக்கள்", slug: "fragrant-flowers", products: split([
    "Champak|செண்பகம்", "Ylang-Ylang|மனோரஞ்சிதம்", "Tonkin Jasmine|கொடி சம்பங்கி", "Jasmine|மல்லி", "Crossandra|கனகாம்பரம்", "Royal Jasmine|ஜாதி மல்லி", "Indian Jasmine|முல்லை", "Butterfly Pea|ககாதான்", "Henna Flower|மருதாணி பூ", "Coral Jasmine|பாரிஜாதம்", "Oleander|அரளி", "Country Tuberose|நாட்டு சம்பங்கி", "Hybrid Champak|ஹைபிரிட் சம்பங்கி", "Fragrant Screw Pine|தாழம்பூ", "Ixora|விருச்சி", "Marikozhunthu|மரிக்கொழுந்து",
  ]) },
  { id: "samanthi", name: "Samanthi", tamilName: "சாமந்தி", slug: "samanthi", products: split([
    "Ishwarya Samanthi|ஐஸ்வர்யா சாமந்தி", "Paper Samanthi|பேப்பர் சாமந்தி", "Colour Samanthi|கலர் சாமந்தி", "Sendu Samanthi|செண்டு சாமந்தி", "Sangu Poo|சங்கு பூ", "Lady Poo|லேடி பூ",
  ]) },
  { id: "roses", name: "Roses", tamilName: "ரோஸ்", slug: "roses", products: split([
    "Panner Rose|பன்னீர் ரோஸ்", "Naatu Panner Rose|நாட்டு பன்னீர் ரோஸ்", "Simla Rose|சிம்லா ரோஸ்", "Peice Rose|பீஸ் ரோஸ்", "Karuppu Rose|கருப்பு ரோஸ்", "Chocolate Rose|சாக்லேட் ரோஸ்", "Button Rose|பட்டன் ரோஸ்",
  ]) },
  { id: "lotus", name: "Lotus", tamilName: "தாமரை", slug: "lotus", products: split([
    "White Lotus|வெள்ளை தாமரை", "Pink Lotus|செந்தாமரை", "Alli Lotus|அல்லி தாமரை", "Olai Lotus|ஓலை தாமரை",
  ]) },
  { id: "leaves", name: "Leaves", tamilName: "இலை வகைகள்", slug: "leaves", products: split([
    "Thulasi|துளசி", "Thiruneer Pachai|திருநீறு பச்சை", "Maruvu|மருவு", "Thavanam|தவனம்", "Vilvam|வில்வம்", "Vilvam Kaai|வில்வம் காய்", "Lotus Leaf|தாமரை இலை", "Lotus Kaai|தாமரை காய்", "Panner Ilai|பன்னீர் இலை", "Pachai|பச்சை", "Nochi Ilai|நொச்சி இலை", "Maruthani Ilai|மருதாணி இலை", "Vanni Ilai|வன்னி இலை", "Aadathoda Ilai|ஆடாதோட இலை", "Paalai|பாலை", "Savuku|சவுக்கு",
  ]) },
  { id: "decorative-flowers", name: "Decorative Flowers", tamilName: "அலங்கார பூக்கள்", slug: "decorative-flowers", products: split([
    "Gerbera", "Asparagus", "Rose", "Harika Leaves", "Pillars (Y.B.W. Filling)", "Goldenrod", "Foam Box", "Hybrid Crishnatham", "Carnation", "Asiatic Lily", "Oriental Lily", "Double Gladiolus", "Orchid", "Cyprus", "Anthurium", "Limonium", "Rose Cut Roses",
  ]) },
  { id: "decoration-items", name: "Decoration Items", tamilName: "அலங்கார பொருட்கள்", slug: "decoration-items", products: split(["Foam", "Vaada Malli", "Kozhikonda"]) },
];

const slugify = (value) => value.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
export const businessCategories = definitions.map(({ products, ...item }, index) => ({ ...item, displayOrder: index, visible: true }));
export const businessProducts = definitions.flatMap((category) => category.products.map((product) => ({
  id: `biz-${category.id}-${slugify(product.name)}`,
  ...product,
  categoryId: category.id,
  category: category.name,
  status: "draft",
  ...(product.name === "Tonkin Jasmine" || product.name === "Sangu Poo" ? { availability: "preorder" } : {}),
})));
export const catalogueCounts = Object.fromEntries(definitions.map(({ id, products }) => [id, products.length]));
