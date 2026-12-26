import Phaser from "phaser";
import { element, menu, showScreen } from "./arcadeScreens";
import {
  buySkin,
  equipSkin,
  getShopProfile,
  SKIN_CATALOG,
  type SkinId,
} from "./profile";
import { sfx } from "./sounds";
import { track } from "./telemetry";

export class MenuScene extends Phaser.Scene {
  constructor() {
    super("MenuScene");
  }

  create(): void {
    const play = element<HTMLButtonElement>("menu-play");
    const shop = element("arcade-shop");
    const shopOpen = element<HTMLButtonElement>("shop-open");
    const shopBack = element<HTMLButtonElement>("shop-back");
    const shopBalance = element("shop-balance");
    const shopWarning = element("shop-storage-warning");
    const catalog = element("shop-catalog");
    const skins = (Object.keys(SKIN_CATALOG) as SkinId[]).map((id) => {
      const { url, name, price } = SKIN_CATALOG[id];
      const card = document.createElement("li");
      const image = document.createElement("img");
      const info = document.createElement("div");
      const title = document.createElement("strong");
      const cost = document.createElement("small");
      const button = document.createElement("button");
      image.src = url;
      image.alt = "";
      image.width = image.height = 64;
      title.id = `skin-${id}`;
      title.textContent = name;
      cost.className = "shop-price";
      cost.textContent = price === 0 ? "Бесплатно" : `Цена: ${price} монет`;
      button.type = "button";
      button.setAttribute("aria-describedby", title.id);
      info.append(title, cost);
      card.append(image, info, button);
      return { id, card, button, price };
    });
    element("shop-skins").replaceChildren(...skins.map(({ card }) => card));
    const listeners = new AbortController();
    const options = { signal: listeners.signal };
    let leaving = false;
    showScreen(menu, play);

    function renderShop(): void {
      const { coins, equipped, unlocked, persistent } = getShopProfile();
      shopBalance.textContent = coins.toLocaleString("ru-RU");
      shopWarning.hidden = persistent;
      for (const { id, button, price } of skins) {
        const selected = equipped === id;
        const owned = unlocked.includes(id);
        button.textContent = selected ? "Выбран" : owned ? "Выбрать" : "Купить";
        button.dataset.selected = String(selected);
        button.disabled = selected || (!owned && coins < price);
      }
    }

    function closeShop(): void {
      shop.hidden = true;
      showScreen(menu, shopOpen);
    }

    shopOpen.addEventListener(
      "click",
      () => {
        if (leaving || !shop.hidden) return;
        renderShop();
        const { coins, unlocked, equipped } = getShopProfile();
        const affordable = skins
          .filter(({ id, price }) => !unlocked.includes(id) && coins >= price)
          .map(({ id }) => id);
        track("shop_opened", {
          coins_balance: coins,
          affordable_count: affordable.length,
          affordable_skins: affordable.join(","),
          owned_count: unlocked.length,
          equipped_skin: equipped,
        });
        menu.inert = true;
        menu.hidden = true;
        showScreen(shop, shopBack);
        catalog.scrollTop = 0;
      },
      options,
    );
    shopBack.addEventListener("click", closeShop, options);

    for (const { id, button, price } of skins) {
      button.addEventListener(
        "click",
        (event) => {
          // A second click in the same gesture must not equip a newly purchased skin.
          if (event.detail > 1) return;
          const profile = getShopProfile();
          const owned = profile.unlocked.includes(id);
          const coinsBefore = profile.coins;
          const changed = owned ? equipSkin(id) : buySkin(id);
          if (!changed) return;
          if (!owned) {
            track("skin_purchased", {
              skin_id: id,
              // Metrica reads `price` as the goal revenue, so the price needs
              // its own parameter name to reach the "Параметры целей" report.
              skin_price: price,
              coins_before: coinsBefore,
              coins_after: getShopProfile().coins,
            });
          }
          renderShop();
          if (button.disabled) shopBack.focus();
        },
        options,
      );
    }

    shop.addEventListener(
      "keydown",
      (event) => {
        if (event.key === "Escape") {
          event.preventDefault();
          closeShop();
        } else if (event.key === "Tab") {
          if (
            document.activeElement === (event.shiftKey ? catalog : shopBack)
          ) {
            event.preventDefault();
            (event.shiftKey ? shopBack : catalog).focus();
          }
        } else if (
          event.repeat &&
          (event.key === "Enter" || event.key === " ")
        ) {
          event.preventDefault();
        }
      },
      options,
    );

    play.addEventListener(
      "click",
      () => {
        if (leaving || !shop.hidden) return;
        leaving = true;
        menu.inert = true;
        sfx.unlock();
        this.scene.start("GameScene", { runSource: "menu_play" });
      },
      options,
    );

    this.events.once("shutdown", () => {
      listeners.abort();
      menu.hidden = true;
      shop.hidden = true;
    });
  }
}
