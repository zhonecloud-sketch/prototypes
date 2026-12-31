#! python3.11
"""Play the live FedSim game in a local, temporary browser session."""

import asyncio
from io import BytesIO
from pathlib import Path
from random import randint
import tkinter as tk
import winreg

from PIL import Image, ImageTk
from playwright.async_api import Error as BrowserError, async_playwright


GAME = "https://monetary.gameanything.cc/game/index.html?lang=en"
SITE = "https://fedsim-policy-lab.zhonecloud.chatgpt.site/"
WIDTH, HEIGHT = 410, 672
GREEN, INK, MUTED = "#103e34", "#112f29", "#48655a"
PAPER, MINT = "#f5f8f3", "#dcefe3"


def installed_browsers():
    browsers = {}
    for name, exe in [("Brave", "brave.exe"), ("Chrome", "chrome.exe"),
                      ("Edge", "msedge.exe")]:
        key = rf"SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\{exe}"
        for hive in (winreg.HKEY_CURRENT_USER, winreg.HKEY_LOCAL_MACHINE):
            try:
                path = winreg.QueryValue(hive, key).strip('"')
            except OSError:
                continue
            if Path(path).is_file():
                browsers[name] = path
                break
    return browsers


async def load_policy(context, method, priority):
    brain = await context.new_page()
    await brain.goto(SITE, wait_until="domcontentloaded")
    await brain.evaluate("""async ([method, goal]) => {
        const {loadPolicy} = await import('./player.js');
        const policy = await loadPolicy(method, goal);
        let prior = 0, rate = 4.5;
        window.choose = obs => {
            const event = FedNetwork.news.indexOf(obs.news);
            if (event < 0) throw Error('Unknown economic event');
            const pair = policy({...obs, event, delta: obs.rate - rate, prior});
            rate = obs.rate;
            prior = FedNetwork.answers.indexOf(pair[1]) - 1;
            return pair;
        };
    }""", [method, priority])
    return brain


class FedSim:
    def __init__(self, root):
        self.task = None
        self.session = None
        self.shutdown = None
        self.stopping = False
        self.closing = False
        self.manual = False
        self.move = None
        self.clicks = []
        root.title("FedSim  ·  A year at the Fed")
        root.protocol("WM_DELETE_WINDOW", self.close)
        root.resizable(False, False)
        root.configure(bg=GREEN)
        root.option_add("*Font", "{Segoe UI} -15")
        self.mode = tk.StringVar(value="manual")
        self.browsers = installed_browsers()
        self.browser = tk.StringVar(value=next(iter(self.browsers), ""))
        self.goal = tk.StringVar(value="prices")
        self.replay = tk.StringVar(value="1")
        self.status = tk.StringVar()

        panel = tk.Frame(root, bg=PAPER, width=328, height=606)
        panel.pack(side="left", fill="y")
        panel.pack_propagate(False)
        controls = tk.Frame(panel, bg=PAPER)
        controls.pack(fill="both", expand=True, padx=24, pady=20)
        tk.Label(controls, text="FedSim", font=("Georgia", -38, "bold"),
                 fg=GREEN, bg=PAPER).pack(anchor="w")
        tk.Label(controls, text="A year at the Fed", fg=MUTED,
                 bg=PAPER).pack(anchor="w")

        def section(text):
            tk.Label(controls, text=text, font=("Segoe UI", -14, "bold"),
                     bg=PAPER, fg=INK).pack(anchor="w", pady=(13, 5))
            row = tk.Frame(controls, bg=PAPER)
            row.pack(fill="x")
            return row

        def choice(row, label, var, value):
            return tk.Radiobutton(
                row, text=label, variable=var, value=value,
                command=self.options,
                indicatoron=False, relief="flat", offrelief="flat", bd=0,
                bg="white", fg=GREEN, selectcolor=MINT, activebackground=MINT,
                anchor="w", padx=10, pady=7, cursor="hand2")

        row = section("Browser")
        self.browser_buttons = []
        for name in self.browsers:
            button = choice(row, name, self.browser, name)
            button.pack(side="left", expand=True, fill="x", padx=1)
            self.browser_buttons.append(button)
        row = section("Play mode")
        self.modes = []
        for value, label in [("manual", "Manual"), ("ml", "ML solution"),
                             ("search", "Search & optimization")]:
            button = choice(row, label, self.mode, value)
            button.pack(fill="x", pady=1)
            self.modes.append(button)
        row = section("Autoplay priority")
        self.goals = [choice(row, "Inflation", self.goal, "prices"),
                      choice(row, "Unemployment", self.goal, "jobs")]
        for button in self.goals:
            button.pack(side="left", fill="x", expand=True, padx=1)
        row = section("Replay number   ·   1 to 100,000")
        self.entry = tk.Entry(row, textvariable=self.replay, width=10,
                              relief="flat", fg=INK, justify="center")
        self.entry.pack(side="left", expand=True, fill="both", padx=(0, 6))
        self.random = tk.Button(
            row, text="Random", relief="flat", bg=MINT, fg=GREEN, bd=0,
            cursor="hand2", padx=12, pady=6,
            command=lambda: self.replay.set(str(randint(1, 100000))))
        self.random.pack(side="right")
        self.start = tk.Button(
            controls, text="Start game", command=self.toggle, bg=GREEN,
            activebackground="#22604d", activeforeground="white", fg="white",
            relief="flat", bd=0, font=("Segoe UI", -16, "bold"), pady=11,
            cursor="hand2")
        self.start.pack(side="bottom", fill="x")
        tk.Label(controls, textvariable=self.status, wraplength=274,
                 justify="left", fg=MUTED, bg=PAPER).pack(
                     side="bottom", anchor="w", pady=12)

        h = min(HEIGHT, root.winfo_screenheight() - 132)
        self.size = (round(WIDTH * h / HEIGHT), h)
        self.view = tk.Canvas(root, width=self.size[0], height=h,
                              bg=GREEN, highlightthickness=0)
        self.view.pack(side="right", padx=16, pady=16)
        self.view.bind("<Motion>", self.pointer)
        self.view.bind("<Button-1>", self.pointer)
        self.cover("Twelve meetings.\nOne interest rate.")
        self.options()

    def cover(self, title):
        self.view.delete("all")
        x, y = (v // 2 for v in self.size)
        gold = "#ebcc86"
        self.view.create_polygon(x-82, y-66, x, y-112, x+82, y-66,
                                 fill="", outline=gold, width=2)
        self.view.create_oval(x-9, y-92, x+9, y-74, outline=gold, width=2)
        for i in range(-60, 61, 30):
            self.view.create_rectangle(x+i-5, y-59, x+i+5, y+4, outline=gold)
        for i in (11, 17):
            self.view.create_line(x-80, y+i, x+80, y+i, fill=gold, width=2)
        self.view.create_text(x, y+80, text=title, fill=PAPER,
                              font=("Georgia", -26), justify="center")
        self.screen = self.view.create_image(0, 0, anchor="nw")

    def options(self):
        state = "disabled" if self.task else "normal"
        controls = [*self.browser_buttons, *self.modes, self.entry, self.random]
        for control in controls:
            control.configure(state=state)
        manual = self.mode.get() == "manual"
        for button in self.goals:
            button.configure(state="disabled" if manual else state)
        if not self.browsers:
            self.start.configure(state="disabled")
            self.status.set("Install Brave, Chrome or Edge and reopen FedSim.")
        elif not self.task:
            self.status.set("Move and click inside the game to play." if manual
                            else "Watch the agent play all 12 meetings.")

    def toggle(self):
        if self.task:
            self.stopping = True
            self.start.configure(state="disabled")
            self.status.set("Closing the game…")
            # Let any in-flight Playwright call finish as the browser closes.
            if self.session and not self.shutdown:
                self.shutdown = asyncio.create_task(self.session.close())
            return
        number = self.replay.get().strip()
        if (not number.isdecimal() or len(number) > 6
                or not 1 <= int(number) <= 100000):
            self.status.set("Enter a replay number from 1 to 100,000.")
            self.entry.focus_set()
            return
        self.cover("Opening game…")
        self.status.set("Connecting to the English game…")
        self.task = asyncio.create_task(self.play(int(number)))
        self.task.add_done_callback(self.finished)
        self.start.configure(text="Stop game")
        self.options()

    def close(self):
        self.closing = True
        if self.task and not self.stopping:
            self.toggle()

    def finished(self, task):
        self.task = None
        self.manual = False
        self.move = None
        self.clicks.clear()
        self.start.configure(text="Play again", state="normal")
        self.options()
        error = task.exception()
        if self.stopping:
            self.stopping = False
            self.cover("Game stopped")
            self.status.set("Choose a mode and start again.")
        elif error:
            self.cover("Game unavailable")
            self.status.set(str(error).partition("\n")[0][:92])
            self.start.configure(text="Try again")
        else:
            self.status.set(task.result())

    def pointer(self, event):
        if not self.manual:
            return
        w, h = self.size
        if 0 <= event.x < w and 0 <= event.y < h:
            self.move = (event.x * WIDTH / w, event.y * HEIGHT / h)
            if event.type == tk.EventType.ButtonPress:
                self.clicks.append(self.move)
                self.move = None

    async def show(self, page):
        data = await page.screenshot(type="jpeg", quality=90)
        image = Image.open(BytesIO(data))
        if image.size != self.size:
            image = image.resize(self.size, Image.Resampling.LANCZOS)
        self.image = ImageTk.PhotoImage(image)
        self.view.itemconfigure(self.screen, image=self.image)

    async def play_manual(self, page):
        self.manual = True
        self.status.set("Move and click inside the game to play.")
        while True:
            if page.url != GAME:
                raise ValueError("The browser left the game.")
            if self.clicks:
                await page.mouse.click(*self.clicks.pop(0))
            elif self.move:
                point, self.move = self.move, None
                await page.mouse.move(*point)
            await self.show(page)
            if await page.evaluate("() => window.__GA__.state().outcome"):
                self.manual = False
                return
            await asyncio.sleep(0.025)

    async def autoplay(self, page, brain):
        for meeting in range(1, 13):
            observation = await page.evaluate("""() => {
                const s = window.__GA__.state();
                return {month:s.month, p:Math.round(s.headline*10),
                        u:Math.round(s.unemp*10), trust:s.cred,
                        rate:s.rate, news:s.news};
            }""")
            pair = await brain.evaluate("obs => window.choose(obs)",
                                        observation)
            for stage, action in zip(("decide", "press"), pair, strict=True):
                legal = await page.evaluate("""([month, stage, id]) => {
                    const api = window.__GA__, s = api.state();
                    return s.month === month && s.stage === stage &&
                           api.legalActions().some(a => a.id === id);
                }""", [meeting, stage, action])
                if not legal:
                    raise ValueError("The game rejected the selected action.")
                step = ("Setting rates" if stage == "decide"
                        else "Answering the press")
                self.status.set(f"Meeting {meeting} of 12  ·  {step}")
                button = page.locator(f'[data-ga-action="{action}"]')
                await button.hover()
                await button.evaluate("""el => el.animate(
                    [{outline:'4px solid #00785b', outlineOffset:'3px'}],
                    {duration:900, direction:'reverse'})""")
                await asyncio.sleep(0.15)
                await self.show(page)
                await asyncio.sleep(0.55)
                await button.click()
                await asyncio.sleep(0.4)
                await self.show(page)

    async def play(self, replay):
        name = self.browser.get()
        async with async_playwright() as pw:
            try:
                browser = await pw.chromium.launch(
                    executable_path=self.browsers[name], headless=True,
                    chromium_sandbox=True)
            except BrowserError as error:
                raise RuntimeError(
                    f"Could not open {name}. Check its installation.") from error
            try:
                if self.stopping:
                    return
                self.session = browser
                context = await browser.new_context(
                    viewport={"width": WIDTH, "height": HEIGHT},
                    accept_downloads=False)
                page = await context.new_page()
                page.set_default_timeout(15000)
                await page.goto(GAME, wait_until="domcontentloaded")
                await page.locator('[data-ga-action="hold"]').wait_for()
                await page.evaluate("""id => {
                    if (window.__GA__?.version !== 1)
                        throw Error('Unknown game version');
                    window.__GA__.reset(id);
                }""", replay)
                await self.show(page)
                if self.mode.get() == "manual":
                    await self.play_manual(page)
                else:
                    self.status.set("Loading the autoplay strategy…")
                    brain = await load_policy(
                        context, self.mode.get(), self.goal.get())
                    await page.bring_to_front()
                    await self.autoplay(page, brain)
                await asyncio.sleep(0.9)
                await self.show(page)
                result = await page.evaluate("""() => {
                    const {outcome, headline, unemp} = window.__GA__.state();
                    return {outcome, headline, unemp};
                }""")
                if result["outcome"] not in ("won", "lost"):
                    raise ValueError("The game did not report a result.")
                return (f"{result['outcome'].title()}  ·  Replay {replay}\n"
                        f"Inflation {result['headline']:.2f}%  ·  "
                        f"Unemployment {result['unemp']:.2f}%")
            finally:
                self.session = None
                shutdown, self.shutdown = self.shutdown, None
                await (shutdown or browser.close())


async def main():
    root = tk.Tk()
    app = FedSim(root)
    while not app.closing or app.task:
        root.update()
        await asyncio.sleep(0.01)
    root.destroy()


if __name__ == "__main__":
    asyncio.run(main())
