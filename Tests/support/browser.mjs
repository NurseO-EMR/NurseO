// Runs inside the browser container. Takes one command per request from browser.sh and answers with what a user would now see.
import fs from "node:fs";
import http from "node:http";
import { chromium } from "playwright";

const HELP = `Commands (every action answers with the page's address, new pop-up messages and problems, and the page contents):
  open <path>              open a page, e.g. open nurseo_admin/patient/view
  look [ref]               show the page contents again, or only the part with that ref
  shot [name] [full]       take a screenshot and print where it is saved ("full" = the whole page, not just the screen)
  click <ref> | dblclick <ref> | hover <ref>
  fill <ref> <text>        replace the text of a field (also date 2000-01-31 and time 08:30 fields)
  type <text>              type with the keyboard into whatever has the focus
  press <key>              press a key, e.g. press Enter, press Tab, press Escape
  select <ref> <option>    choose an option of a normal dropdown by its text
  value <ref>              what a field currently contains
  back | reload
  wait <ms>
  size <width> <height>    change the window size (starts at 1440 900)
  break <text>             make server calls whose name contains this text fail, e.g. break updatePatient
  unbreak                  let all calls through again
  new                      start over with a fresh browser (no history or cache)
Instead of a ref you can give the exact text of a button, link or field label: click "Next", fill "Weight" 80.
Put -q first to get only the new messages and not the page contents. Refs then stay valid, so you can fill a whole form
in one go: ./browser.sh -q fill e15 Ann && ./browser.sh -q fill e18 80 && ./browser.sh click Next
Refs look like e12 and are shown as [ref=e12]. They change when the page changes, so use the ones from the latest answer.
An icon without a label shows up as "img" or "generic" with a ref; take a screenshot to see what it is.`;

const LIMIT = 9000;
const SHOTS = "/reports/screenshots";
const browser = await chromium.launch();
let context, page, events = [], broken = [], quiet = false;

async function fresh() {
    await context?.close();
    events = []; broken = [];
    // a US time zone on purpose: date bugs often only show up west of UTC
    context = await browser.newContext({ viewport: { width: 1440, height: 900 }, timezoneId: "America/New_York" });
    // a headless browser refuses the screen lock, a real one allows it
    await context.addInitScript(() => Object.defineProperty(navigator, "wakeLock", { value: { request: async () => ({}) } }));
    // Next's own error screen (only in dev) would cover the page. Errors are in the messages instead.
    await context.addInitScript(() => document.addEventListener("DOMContentLoaded", () => {
        const style = document.createElement("style");
        style.textContent = "nextjs-portal { display: none !important }";
        document.head.append(style);
    }));
    context.on("page", watch);
    page = await context.newPage();
}

function watch(p) {
    page = p; // links that open a new tab: carry on there
    p.setDefaultTimeout(8000);
    p.on("close", () => { if (page === p) page = context.pages().at(-1); });
    p.on("pageerror", (e) => events.push("uncaught error in the page: " + e.message.slice(0, 300)));
    p.on("dialog", (d) => { events.push(`browser ${d.type()} box, answered OK: ${d.message()}`); void d.accept(); });
    p.on("response", (r) => { if (r.status() >= 400) events.push(`server answered ${r.status()}: ${r.url().slice(0, 160)}`); });
    // the app logs every pop-up message, that way none is missed when it disappears after 3 seconds
    p.on("console", (m) => {
        const t = m.text();
        if (/React DevTools|\[HMR\]|\[Fast Refresh\]|Download the|^%c|Warning:/.test(t) || t.startsWith("Failed to load resource")) return;
        events.push(`${m.type() === "error" ? "message or error" : "message"}: ${t.slice(0, 300)}`);
    });
}

const isRef = (target) => /^(f\d+)?e\d+$/.test(target);

// A ref, or the exact text of a button, link or field label. Fails right away instead of waiting for it to show up.
async function find(target) {
    if (isRef(target)) {
        const found = page.locator(`aria-ref=${target}`);
        if (!(await found.count())) throw new Error(`${target} is not on the page any more, run look for the current refs`);
        return found;
    }
    const name = { name: target, exact: true };
    const options = [
        page.getByRole("button", name).or(page.getByRole("link", name)).or(page.getByRole("tab", name)),
        page.getByLabel(target, { exact: true }),
        page.getByText(target, { exact: true }),
    ];
    for (const option of options) {
        const visible = option.filter({ visible: true }), count = await visible.count();
        if (count === 1) return visible;
        if (count > 1) throw new Error(`"${target}" is on the page ${count} times, use a ref`);
    }
    throw new Error(`nothing on the page is called "${target}"`);
}

async function settle() {
    await page.waitForLoadState("load").catch(() => {});
    // wait until React runs, clicks before that are lost
    await page.waitForFunction(() => {
        const el = document.querySelector("#__next *");
        return !el || Object.keys(el).some((k) => k.startsWith("__react"));
    }, undefined, { timeout: 15000 }).catch(() => {});
    await page.waitForTimeout(300);
    await page.waitForLoadState("networkidle", { timeout: 5000 }).catch(() => {});
    await page.waitForTimeout(900); // the steps slide in
}

// The line at i and everything inside it
function block(lines, i) {
    const depth = lines[i].search(/\S/);
    let end = i + 1;
    while (end < lines.length && lines[end].search(/\S/) > depth) end++;
    return lines.slice(i, end).join("\n");
}

function header() {
    const news = [...new Set(events.splice(0))];
    return `page: ${page.url()}\n` + (news.length ? "since the last command:\n" + news.map((e) => "  - " + e).join("\n") : "no new messages");
}

async function describe(ref) {
    let text = await page._snapshotForAI();
    const lines = text.split("\n");
    if (ref) {
        const i = lines.findIndex((l) => l.includes(`[ref=${ref}]`));
        if (i < 0) return `ref ${ref} is not on the page any more, run look`;
        text = block(lines, i);
    } else {
        // an open dialog is at the very end of the page, where it could be cut off
        const i = lines.findIndex((l) => /^\s*- (alert)?dialog\b/.test(l));
        if (i >= 0) text = `OPEN DIALOG:\n${block(lines, i)}\nWHOLE PAGE:\n${text}`;
    }
    if (text.length > LIMIT) text = text.slice(0, LIMIT) + `\n... cut off, ${text.length - LIMIT} more characters. Use "look <ref>" for one part or search on the page.`;
    return `${header()}\ncontents:\n${text}`;
}

const act = (fn) => async (...a) => { await fn(...a); await settle(); return quiet ? header() : await describe(); };
const commands = {
    help: async () => HELP,
    open: act((path) => page.goto(/^http:\/\/localhost:/.test(path) ? path : process.env.APP_URL + path.replace(/^\/?(nurseo\/)?/, ""))),
    look: (ref) => describe(ref),
    shot: async (name = "page", full) => {
        const file = `${new Date().toISOString().replace(/\D/g, "").slice(0, 14)}-${name.replace(/[^\w-]/g, "_")}.png`;
        fs.mkdirSync(SHOTS, { recursive: true });
        await page.screenshot({ path: `${SHOTS}/${file}`, fullPage: full === "full" });
        return `saved ${process.env.SHOTS_ON_HOST}/${file}`;
    },
    click: act(async (ref) => (await find(ref)).click()),
    dblclick: act(async (ref) => (await find(ref)).dblclick()),
    hover: act(async (ref) => (await find(ref)).hover()),
    fill: act(async (ref, text = "") => (await find(ref)).fill(text)),
    type: act((text) => page.keyboard.type(text, { delay: 20 })),
    press: act((key) => page.keyboard.press(key)),
    select: act(async (ref, option) => (await find(ref)).selectOption({ label: option })),
    value: async (ref) => JSON.stringify(await (await find(ref)).inputValue()),
    back: act(() => page.goBack()),
    reload: act(() => page.reload()),
    wait: act((ms) => page.waitForTimeout(Math.min(Number(ms) || 0, 30000))),
    size: act((width, height) => page.setViewportSize({ width: Number(width), height: Number(height) })),
    break: async (text) => {
        broken.push(text);
        await context.unroute("**/api/trpc/**");
        await context.route("**/api/trpc/**", (r) => broken.some((b) => r.request().url().split("?")[0].includes(b)) ? r.abort() : r.continue());
        return `calls containing ${broken.join(", ")} now fail`;
    },
    unbreak: async () => { broken = []; await context.unroute("**/api/trpc/**"); return "all calls work again"; },
    new: async () => { await fresh(); return "fresh browser, use open"; },
};

await fresh();
let queue = Promise.resolve(); // one command at a time
http.createServer((req, res) => {
    let body = "";
    req.on("data", (d) => (body += d));
    req.on("end", () => {
        queue = queue.then(async () => {
            const words = new URLSearchParams(body).getAll("a");
            quiet = words[0] === "-q";
            const [name = "help", ...args] = quiet ? words.slice(1) : words;
            try {
                if (!Object.hasOwn(commands, name)) throw new Error(`unknown command ${name}\n${HELP}`);
                res.end((await commands[name](...args)) + "\n");
            } catch (e) {
                res.statusCode = 400;
                // eslint-disable-next-line no-control-regex
                res.end(`FAILED ${name}: ${String(e.message).replace(/\u001b\[\d+m/g, "").slice(0, 1200)}\n`);
            }
        });
    });
}).listen(3997, "127.0.0.1");
