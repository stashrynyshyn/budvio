/**
 * Price catalog tools. Use the same schemas as the calculator.
 *
 *   npm run prices:check                                — validate every catalog file and show coverage
 *   npm run prices:import -- file.csv [--city kyiv] [--dry-run]
 *                                                       — add prices from a table (manual update)
 *   npm run prices:stale [-- --days 150]                — prices that need re-checking
 *   npm run prices:update -- --adapter file --city lviv --input list.csv [--dry-run]
 *                                                       — collect prices automatically into prices/incoming/ (unverified)
 *   npm run prices:accept -- prices/incoming/x.json [--dry-run]
 *                                                       — move reviewed (verified: true) prices into the catalog
 */
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import {
  CATALOG_CITIES,
  CITY_FILES,
  CITY_LABELS,
  DEFAULT_PRICE_BOOK,
  ITEM_DEFINITIONS,
  liveCityLabels,
  categoryOf,
  cityCatalogSchema,
  createPriceBook,
  priceRecordSchema,
  recordId,
  sourcesFileSchema,
  type CatalogCity,
  type CityCatalogData,
  type PriceRecordData,
} from "../src/lib/price-catalog";
import { csvToRecords, mergeRecords, toFileRecord } from "./price-csv";
import { ADAPTERS } from "./price-adapters";
import { csvToProducts, mergeProducts } from "./product-csv";
import { MATERIAL_RECIPES, CATEGORY_BY_ID, specSignature, productsFileSchema, type ProductsFileData } from "../src/lib/material-schema";

const ROOT = path.join(__dirname, "..", "prices");
const CATALOG_DIR = path.join(ROOT, "catalog");
const INCOMING_DIR = path.join(ROOT, "incoming");
const SOURCES_PATH = path.join(ROOT, "sources.json");
const PRODUCTS_DIR = path.join(ROOT, "products");
const productsPath = (city: CatalogCity) => path.join(PRODUCTS_DIR, `${city}.json`);

const cityPath = (city: CatalogCity) => path.join(CATALOG_DIR, `${city}.json`);
const readJson = (p: string) => JSON.parse(readFileSync(p, "utf8"));
const today = (now = new Date()) => now.toISOString().slice(0, 10);

function readCity(city: CatalogCity): CityCatalogData & { $comment?: string } {
  if (!existsSync(cityPath(city))) {
    throw new Error(`Немає файлу prices/catalog/${city}.json. Створіть його за зразком kyiv.json і підключіть у src/lib/price-catalog.ts (CITY_FILES).`);
  }
  return readJson(cityPath(city));
}
function writeCity(city: CatalogCity, data: CityCatalogData & { $comment?: string }) {
  writeFileSync(cityPath(city), JSON.stringify(data, null, 2) + "\n");
}

function flag(args: string[], name: string): string | undefined {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
}

/* ---------- check ---------- */

export function check(now = new Date()): boolean {
  let ok = true;
  const files = readdirSync(CATALOG_DIR).filter((f) => f.endsWith(".json"));
  const datas: unknown[] = [];
  for (const f of files) {
    const data = readJson(path.join(CATALOG_DIR, f));
    const parsed = cityCatalogSchema.safeParse(data);
    if (!parsed.success) {
      ok = false;
      console.error(`✗ ${f}: неправильна структура`);
      for (const i of parsed.error.issues.slice(0, 20)) console.error(`  ${i.path.join(".")}: ${i.message}`);
      continue;
    }
    if (`${parsed.data.city}.json` !== f) {
      ok = false;
      console.error(`✗ ${f}: поле city = «${parsed.data.city}», а файл має називатися ${parsed.data.city}.json`);
    }
    if (!(f in CITY_FILES)) console.log(`⚠ ${f} не підключений до калькулятора — додайте його в CITY_FILES (src/lib/price-catalog.ts).`);
    datas.push(data);
  }

  const sources = sourcesFileSchema.safeParse(readJson(SOURCES_PATH));
  if (!sources.success) {
    ok = false;
    console.error("✗ sources.json: неправильна структура");
    for (const i of sources.error.issues.slice(0, 10)) console.error(`  ${i.path.join(".")}: ${i.message}`);
  }
  const sourceIds = new Set(sources.data?.sources.map((s) => s.id) ?? []);
  for (const s of sources.data?.sources ?? []) {
    if (s.update === "auto" && (!s.adapter || !ADAPTERS[s.adapter])) {
      ok = false;
      console.error(`✗ sources.json: «${s.id}» оновлюється автоматично, але адаптера «${s.adapter ?? ""}» немає.`);
    }
  }

  const book = createPriceBook(datas, files);
  for (const p of book.problems) {
    ok = false;
    console.error(`✗ ${p.file ?? ""} запис ${p.index + 1}, ${p.item}: ${p.message}`);
  }
  for (const r of book.allRecords) {
    if (Date.parse(`${r.checkedAt}T00:00:00Z`) > now.getTime()) {
      ok = false;
      console.error(`✗ ${r.city}: ${r.item} — дата перевірки ${r.checkedAt} у майбутньому.`);
    }
    if (r.source.id && !sourceIds.has(r.source.id)) {
      ok = false;
      console.error(`✗ ${r.city}: ${r.item} посилається на джерело «${r.source.id}», якого немає в sources.json.`);
    }
  }

  console.log(`\nДжерел у реєстрі: ${sourceIds.size}.`);
  const live = liveCityLabels(DEFAULT_PRICE_BOOK.policy);
  if (live.length) {
    console.log(`Реальні ціни в калькуляторі: ${live.join(", ")}. Каталоги інших міст зберігаються, але калькулятор їх не використовує (там демо-ціни з попередженням).`);
  }
  console.log("Каталог (перевірені / усього записів · застарілих):");
  const materialItems = ITEM_DEFINITIONS.filter((i) => i.material).length;
  for (const city of CATALOG_CITIES) {
    const all = book.allRecords.filter((r) => r.city === city);
    if (!all.length && !files.includes(`${city}.json`)) continue;
    const used = book.records.filter((r) => r.city === city);
    const stale = used.filter((r) => (now.getTime() - Date.parse(`${r.checkedAt}T00:00:00Z`)) / 864e5 > r.maxAgeDays).length;
    const mat = new Set(used.filter((r) => r.part === "material").map((r) => r.item)).size;
    const lab = new Set(used.filter((r) => r.part === "labour").map((r) => r.item)).size;
    const groups = new Map<string, number>();
    for (const r of used) groups.set(`${r.item}|${r.part}|${r.level ?? "*"}`, (groups.get(`${r.item}|${r.part}|${r.level ?? "*"}`) ?? 0) + 1);
    const multi = [...groups.values()].filter((n) => n > 1).length;
    console.log(
      `  ${CITY_LABELS[city].padEnd(20)} ${used.length}/${all.length}` +
        (stale ? ` · ⚠ ${stale}` : "") +
        ` · покриття: матеріали ${mat}/${materialItems}, робота ${lab}/${ITEM_DEFINITIONS.length}` +
        (multi ? ` · з кількох джерел: ${multi}` : "") +
        (DEFAULT_PRICE_BOOK.policy.liveCities !== "all" && !DEFAULT_PRICE_BOOK.policy.liveCities.includes(city) ? " · не підключено (демо-ціни)" : ""),
    );
  }
  if (!book.records.length) console.log("  перевірених цін немає — усі ціни в калькуляторі демонстраційні.");
  return checkProducts(now) && ok;
}

/* ---------- products (concrete materials) ---------- */

function checkProducts(now = new Date()): boolean {
  let ok = true;
  const files = existsSync(PRODUCTS_DIR) ? readdirSync(PRODUCTS_DIR).filter((f) => f.endsWith(".json")) : [];
  const datas = files.map((f) => readJson(path.join(PRODUCTS_DIR, f)));
  const book = createPriceBook(datas, files.map((f) => `products/${f}`));
  for (const p of book.problems) {
    ok = false;
    console.error(`✗ ${p.file ?? ""} товар ${p.index + 1}, ${p.item}: ${p.message}`);
  }
  for (const p of book.allProducts) {
    if (Date.parse(`${p.checkedAt}T00:00:00Z`) > now.getTime()) {
      ok = false;
      console.error(`✗ ${p.city}: ${p.brand} ${p.model} — дата перевірки ${p.checkedAt} у майбутньому.`);
    }
  }
  console.log("\nМатеріали (конкретні товари, перевірені / усього):");
  for (const f of files) {
    const city = productsFileSchema.safeParse(readJson(path.join(PRODUCTS_DIR, f))).data?.city as CatalogCity | undefined;
    if (!city) continue;
    const used = book.products.filter((p) => p.city === city);
    const all = book.allProducts.filter((p) => p.city === city);
    const stale = used.filter((p) => (now.getTime() - Date.parse(`${p.checkedAt}T00:00:00Z`)) / 864e5 > p.maxAgeDays).length;
    console.log(`  ${CITY_LABELS[city].padEnd(20)} ${used.length}/${all.length}${stale ? ` · ⚠ ${stale} застарілих` : ""}`);
    // Groups with different key characteristics are not combined: the calculator keeps demo prices there.
    const groups = new Map<string, Set<string>>();
    for (const p of used) {
      const k = `${p.category}|${p.level ?? "*"}`;
      groups.set(k, (groups.get(k) ?? new Set()).add(specSignature(p)));
    }
    for (const [k, sigs] of groups) {
      if (sigs.size > 1) {
        const [cat, level] = k.split("|");
        console.log(`    ⚠ ${CATEGORY_BY_ID[cat]?.label ?? cat} (${level === "*" ? "без рівня" : level}): товари з різними характеристиками — не рівноцінні, калькулятор залишить демо-ціну. Розведіть їх за рівнями (level).`);
      }
    }
    const covered = MATERIAL_RECIPES.filter((r) => r.components.every((c) => used.some((p) => p.category === c.category)));
    console.log(`    позицій кошторису, для яких є всі матеріали: ${covered.length}/${MATERIAL_RECIPES.length}`);
  }
  if (!book.products.length) console.log("  перевірених товарів немає — ціни матеріалів демонстраційні.");
  return ok;
}

function importProducts(file: string, args: string[]) {
  const city = (flag(args, "--city") ?? "lviv") as CatalogCity;
  if (!CATALOG_CITIES.includes(city)) throw new Error(`Невідоме місто «${city}»`);
  const { products, errors } = csvToProducts(readFileSync(file, "utf8"));
  if (errors.length) {
    console.error("✗ Імпорт скасовано, каталог товарів не змінено:");
    for (const e of errors) console.error(`  ${e}`);
    process.exit(1);
  }
  if (!existsSync(productsPath(city))) throw new Error(`Немає файлу prices/products/${city}.json — створіть його за зразком lviv.json.`);
  const current: ProductsFileData & { $comment?: string } = readJson(productsPath(city));
  const next = { ...current, products: mergeProducts(current.products, products) };
  const book = createPriceBook([next], [`products/${city}.json`]);
  if (book.problems.length) {
    console.error("✗ Імпорт скасовано, каталог товарів не змінено:");
    for (const p of book.problems) console.error(`  ${p.item}: ${p.message}`);
    process.exit(1);
  }
  console.log(`Прочитано товарів: ${products.length} (${CITY_LABELS[city]}).`);
  if (args.includes("--dry-run")) return console.log("Пробний запуск — файли не змінено.");
  writeFileSync(productsPath(city), JSON.stringify(next, null, 2) + "\n");
  console.log("Збережено. Перезберіть сайт (npm run build), щоб ціни потрапили в калькулятор.");
  checkProducts();
}

/* ---------- stale ---------- */

function stale(days: number | undefined, now = new Date()) {
  const files = readdirSync(CATALOG_DIR).filter((f) => f.endsWith(".json"));
  const book = createPriceBook(files.map((f) => readJson(path.join(CATALOG_DIR, f))), files);
  const list = book.records
    .map((r) => ({ r, age: Math.floor((now.getTime() - Date.parse(`${r.checkedAt}T00:00:00Z`)) / 864e5) }))
    .filter(({ r, age }) => age > (days ?? r.maxAgeDays))
    .sort((a, b) => b.age - a.age);
  if (!list.length) return console.log("Усі перевірені ціни актуальні.");
  console.log(`Потрібно перевірити ще раз: ${list.length}`);
  for (const { r, age } of list) console.log(`  ${r.city} · ${r.item} (${r.part}) · ${r.source.name} · ${r.checkedAt} (${age} дн.) · ${r.source.url ?? ""}`);
}

/* ---------- import (manual update) ---------- */

function importCsv(file: string, args: string[]) {
  const cityFlag = flag(args, "--city") as CatalogCity | undefined;
  if (cityFlag && !CATALOG_CITIES.includes(cityFlag)) throw new Error(`Невідоме місто «${cityFlag}»`);
  const { records, errors } = csvToRecords(readFileSync(file, "utf8"), { city: cityFlag });
  if (errors.length) {
    console.error("✗ Імпорт скасовано, каталог не змінено:");
    for (const e of errors) console.error(`  ${e}`);
    process.exit(1);
  }
  const cities = [...new Set(records.map((r) => r.city))];
  const next = new Map<CatalogCity, CityCatalogData & { $comment?: string }>();
  for (const city of cities) {
    const cat = readCity(city);
    const incoming = records.filter((r) => r.city === city).map(toFileRecord);
    next.set(city, { ...cat, prices: mergeRecords(cat.prices, incoming) });
  }
  const book = createPriceBook([...next.values()], [...next.keys()].map((c) => `${c}.json`));
  if (book.problems.length) {
    console.error("✗ Імпорт скасовано, каталог не змінено:");
    for (const p of book.problems) console.error(`  ${p.file}: ${p.item} — ${p.message}`);
    process.exit(1);
  }
  console.log(`Прочитано записів: ${records.length} (${cities.map((c) => CITY_LABELS[c]).join(", ")}).`);
  if (args.includes("--dry-run")) return console.log("Пробний запуск — файли не змінено.");
  for (const [city, data] of next) writeCity(city, data);
  console.log("Збережено. Перезберіть сайт (npm run build), щоб ціни потрапили в калькулятор.\n");
  check();
}

/* ---------- update (automatic collection → review queue) ---------- */

async function update(args: string[], now = new Date()) {
  const id = flag(args, "--adapter");
  const city = flag(args, "--city") as CatalogCity | undefined;
  const adapter = id ? ADAPTERS[id] : undefined;
  if (!adapter) {
    console.error(`Вкажіть адаптер: --adapter ${Object.keys(ADAPTERS).join(" | ")}`);
    for (const a of Object.values(ADAPTERS)) console.error(`  ${a.id} — ${a.description}`);
    process.exit(1);
  }
  if (!city || !CATALOG_CITIES.includes(city)) throw new Error("Вкажіть місто: --city kyiv | lviv | ukraine");
  const { prices, skipped } = await adapter.collect({ city, input: flag(args, "--input"), now });
  const records: PriceRecordData[] = [];
  const errors = [...skipped];
  prices.forEach((p, i) => {
    // Automatic prices are never trusted: always unverified until a person checks them.
    const candidate = { ...p, category: categoryOf(p.item), verified: false, method: "auto" as const };
    const parsed = priceRecordSchema.safeParse(candidate);
    if (!parsed.success) errors.push(`запис ${i + 1}: ${parsed.error.issues.map((x) => `${x.path.join(".")} — ${x.message}`).join("; ")}`);
    else records.push({ ...parsed.data, id: recordId(parsed.data) });
  });
  const book = createPriceBook([{ version: 2, city, currency: "UAH", maxAgeDays: 180, prices: records }], ["incoming"]);
  for (const p of book.problems) errors.push(`${p.item}: ${p.message}`);
  console.log(`Адаптер «${adapter.id}»: зібрано ${records.length}, пропущено ${errors.length}.`);
  for (const e of errors.slice(0, 30)) console.log(`  пропущено — ${e}`);
  if (args.includes("--dry-run") || !records.length) return console.log("Файл не створено.");
  const out = path.join(INCOMING_DIR, `${adapter.id}-${city}-${today(now)}.json`);
  const data: CityCatalogData & { $comment: string } = {
    $comment: "Черга на перевірку. Звірте кожну ціну з джерелом, поставте verified: true перевіреним і запустіть npm run prices:accept -- <цей файл>.",
    version: 2,
    city,
    currency: "UAH",
    maxAgeDays: readCity(city).maxAgeDays,
    prices: records,
  };
  writeFileSync(out, JSON.stringify(data, null, 2) + "\n");
  console.log(`Записано: ${path.relative(process.cwd(), out)}`);
}

/* ---------- accept (reviewed queue → catalog) ---------- */

function accept(file: string, args: string[]) {
  const parsed = cityCatalogSchema.safeParse(readJson(file));
  if (!parsed.success) {
    console.error("✗ Файл черги має неправильну структуру:");
    for (const i of parsed.error.issues.slice(0, 20)) console.error(`  ${i.path.join(".")}: ${i.message}`);
    process.exit(1);
  }
  const approved = parsed.data.prices.filter((p) => p.verified);
  const left = parsed.data.prices.length - approved.length;
  if (!approved.length) return console.log("Немає записів із verified: true — каталог не змінено.");
  const cat = readCity(parsed.data.city);
  const next = { ...cat, prices: mergeRecords(cat.prices, approved) };
  const book = createPriceBook([next], [`${parsed.data.city}.json`]);
  if (book.problems.length) {
    console.error("✗ Каталог не змінено:");
    for (const p of book.problems) console.error(`  ${p.item}: ${p.message}`);
    process.exit(1);
  }
  console.log(`До каталогу «${CITY_LABELS[parsed.data.city]}»: ${approved.length} перевірених записів. Не перевірено й пропущено: ${left}.`);
  if (args.includes("--dry-run")) return console.log("Пробний запуск — файли не змінено.");
  writeCity(parsed.data.city, next);
  console.log("Збережено. Файл черги можна видалити. Перезберіть сайт (npm run build).");
}

async function main() {
  const [cmd, ...rest] = process.argv.slice(2);
  const file = rest[0] && !rest[0].startsWith("--") ? rest[0] : undefined;
  try {
    if (cmd === "check") process.exit(check() ? 0 : 1);
    if (cmd === "stale") return stale(flag(rest, "--days") ? Number(flag(rest, "--days")) : undefined);
    if (cmd === "import") {
      if (!file) throw new Error("Вкажіть CSV-файл: npm run prices:import -- ціни.csv [--city kyiv]");
      return importCsv(file, rest);
    }
    if (cmd === "update") return await update(rest);
    if (cmd === "import-products") {
      if (!file) throw new Error("Вкажіть CSV-файл: npm run prices:import-products -- товари.csv [--city lviv]");
      return importProducts(file, rest);
    }
    if (cmd === "accept") {
      if (!file) throw new Error("Вкажіть файл черги: npm run prices:accept -- prices/incoming/<файл>.json");
      return accept(file, rest);
    }
    console.log("Команди: check | import <файл.csv> [--city] | import-products <файл.csv> [--city] | stale [--days N] | update --adapter <id> --city <місто> | accept <файл>");
  } catch (e) {
    console.error(`✗ ${(e as Error).message}`);
    process.exit(1);
  }
}

if (process.argv[1] && process.argv[1].endsWith("prices.ts")) void main();
