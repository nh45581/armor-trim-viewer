// Accessible type-to-filter combobox. The trigger is a real text input, so you
// can click a dropdown and immediately type to narrow the list.

const normalize = (value) => value.toLowerCase().replace(/[^a-z0-9]/g, "");

let counter = 0;

export class Combobox {
  constructor(host, { label, options, value, onChange }) {
    this.id = `cb${++counter}`;
    this.root = host;
    this.options = options;
    this.value = value;
    this.onChange = onChange;
    this.mixed = false;
    this.isOpen = false;
    this.activeIndex = -1;
    this.filtered = options;
    this.openedAt = 0;

    this.build(label);
    this.setValue(value, true);
  }

  build(label) {
    this.root.classList.add("cb");
    this.root.innerHTML = `
      <div class="cb-field">
        <span class="cb-swatch" aria-hidden="true"></span>
        <input class="cb-input" type="text" role="combobox" aria-expanded="false"
          aria-controls="${this.id}-list" aria-autocomplete="list"
          aria-label="${label}" autocomplete="off" spellcheck="false" />
        <span class="cb-caret" aria-hidden="true"></span>
      </div>
      <ul class="cb-list" id="${this.id}-list" role="listbox" aria-label="${label}" hidden></ul>
    `;

    this.field = this.root.querySelector(".cb-field");
    this.input = this.root.querySelector(".cb-input");
    this.swatch = this.root.querySelector(".cb-swatch");
    this.list = this.root.querySelector(".cb-list");

    this.input.addEventListener("focus", () => this.open());
    this.input.addEventListener("click", () => {
      if (!this.isOpen) return;
      if (performance.now() - this.openedAt < 200) return;
      this.close();
      this.restore();
    });
    this.input.addEventListener("input", () => {
      this.mixed = false;
      this.input.classList.remove("is-mixed");
      if (!this.isOpen) this.open();
      this.render(this.input.value);
    });
    this.input.addEventListener("keydown", (event) => this.onKeyDown(event));
    this.input.addEventListener("blur", () => {
      if (!this.isOpen) return;
      this.close();
      this.restore();
    });

    this.list.addEventListener("mousedown", (event) => event.preventDefault());
    this.list.addEventListener("click", (event) => {
      const option = event.target.closest(".cb-option");
      if (!option) return;
      this.select(this.filtered[Number(option.dataset.index)]);
    });

    document.addEventListener(
      "pointerdown",
      (event) => {
        if (!this.isOpen) return;
        if (this.root.contains(event.target)) return;
        this.close();
        this.restore();
      },
      true,
    );

    const closeOnMove = (event) => {
      if (!this.isOpen) return;
      if (event.target === this.list) return;
      this.close();
    };
    window.addEventListener("scroll", closeOnMove, true);
    window.addEventListener("resize", () => this.isOpen && this.close());
  }

  open() {
    if (this.isOpen) return;
    this.isOpen = true;
    this.openedAt = performance.now();
    this.root.classList.add("is-open");
    this.input.setAttribute("aria-expanded", "true");
    this.list.hidden = false;
    this.render("");
    this.position();
    this.input.select();
  }

  close() {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.activeIndex = -1;
    this.root.classList.remove("is-open");
    this.input.setAttribute("aria-expanded", "false");
    this.list.hidden = true;
  }

  position() {
    const rect = this.field.getBoundingClientRect();
    const width = rect.width;
    const left = Math.max(8, Math.min(rect.left, window.innerWidth - width - 8));
    const spaceBelow = window.innerHeight - rect.bottom;
    const openUp = spaceBelow < 250 && rect.top > spaceBelow;

    this.list.style.width = `${width}px`;
    this.list.style.left = `${left}px`;
    this.list.style.maxHeight = `${Math.min(272, Math.max(150, (openUp ? rect.top : spaceBelow) - 18))}px`;
    if (openUp) {
      this.list.style.top = "auto";
      this.list.style.bottom = `${window.innerHeight - rect.top + 6}px`;
    } else {
      this.list.style.bottom = "auto";
      this.list.style.top = `${rect.bottom + 6}px`;
    }
  }

  render(query) {
    const q = normalize(query);
    let matches = this.options;
    if (q) {
      const rank = (option) => {
        if (normalize(option.label).startsWith(q)) return 0;
        if ((option.aliases ?? []).some((alias) => normalize(alias).startsWith(q))) return 1;
        if (normalize(option.label).includes(q)) return 2;
        return 3;
      };
      matches = this.options
        .map((option) => ({ option, rank: rank(option) }))
        .filter((entry) => entry.rank < 3)
        .sort((a, b) => a.rank - b.rank)
        .map((entry) => entry.option);
    }

    this.filtered = matches;
    this.activeIndex = -1;

    const fragment = document.createDocumentFragment();

    if (!matches.length) {
      const empty = document.createElement("li");
      empty.className = "cb-empty";
      empty.textContent = "No matches";
      fragment.appendChild(empty);
    }

    matches.forEach((option, index) => {
      const item = document.createElement("li");
      item.className = "cb-option";
      item.id = `${this.id}-opt-${index}`;
      item.setAttribute("role", "option");
      item.dataset.index = String(index);
      item.setAttribute("aria-selected", String(option.value === this.value));

      const swatch = document.createElement("span");
      swatch.className = "cb-swatch";
      applySwatch(swatch, option);

      const label = document.createElement("span");
      label.className = "cb-option-label";
      label.textContent = option.label;

      item.append(swatch, label);
      if (option.hint) {
        const hint = document.createElement("span");
        hint.className = "cb-option-hint";
        hint.textContent = option.hint;
        item.appendChild(hint);
      }

      fragment.appendChild(item);
    });

    this.list.replaceChildren(fragment);

    if (this.isOpen) this.position();

    const selectedIndex = matches.findIndex((option) => option.value === this.value);
    if (selectedIndex >= 0) this.setActive(selectedIndex, false);
  }

  setActive(index, scroll = true) {
    const items = this.list.querySelectorAll(".cb-option");
    if (!items.length) return;
    this.activeIndex = (index + items.length) % items.length;
    items.forEach((item, i) => item.classList.toggle("is-active", i === this.activeIndex));
    const active = items[this.activeIndex];
    this.input.setAttribute("aria-activedescendant", active.id);
    if (scroll) active.scrollIntoView({ block: "nearest" });
  }

  move(direction) {
    if (!this.filtered.length) return;
    if (this.activeIndex < 0) {
      this.setActive(direction > 0 ? 0 : this.filtered.length - 1);
      return;
    }
    this.setActive(this.activeIndex + direction);
  }

  onKeyDown(event) {
    switch (event.key) {
      case "ArrowDown":
        event.preventDefault();
        if (!this.isOpen) this.open();
        else this.move(1);
        break;
      case "ArrowUp":
        event.preventDefault();
        if (!this.isOpen) this.open();
        else this.move(-1);
        break;
      case "Home":
        if (!this.isOpen) return;
        event.preventDefault();
        this.setActive(0);
        break;
      case "End":
        if (!this.isOpen) return;
        event.preventDefault();
        this.setActive(this.filtered.length - 1);
        break;
      case "Enter":
        event.preventDefault();
        if (!this.isOpen) {
          this.open();
          break;
        }
        if (this.activeIndex >= 0 && this.filtered[this.activeIndex]) {
          this.select(this.filtered[this.activeIndex]);
        } else if (this.filtered.length) {
          this.select(this.filtered[0]);
        }
        break;
      case "Escape":
        if (!this.isOpen) return;
        event.preventDefault();
        this.close();
        this.restore();
        break;
      case "Tab":
        this.close();
        this.restore();
        break;
      default:
        break;
    }
  }

  select(option) {
    if (!option) return;
    this.setValue(option.value, false);
    this.close();
    this.input.blur();
    this.onChange?.(option.value);
  }

  setValue(value, silent) {
    this.value = value;
    this.mixed = false;
    const option = this.options.find((entry) => entry.value === value);
    this.input.value = option ? option.label : "";
    this.input.classList.remove("is-mixed");
    this.applyFieldSwatch(option);
    if (!silent) this.onChange?.(value);
  }

  setMixed() {
    this.mixed = true;
    this.input.value = "Mixed";
    this.input.classList.add("is-mixed");
    this.swatch.className = "cb-swatch";
    this.swatch.style.removeProperty("--swatch");
    this.swatch.style.backgroundImage = "";
  }

  setOptions(options) {
    this.options = options;
    if (this.isOpen) this.render(this.input.value);
    else this.applyFieldSwatch(this.options.find((entry) => entry.value === this.value));
  }

  applyFieldSwatch(option) {
    this.swatch.className = "cb-swatch";
    this.swatch.style.removeProperty("--swatch");
    this.swatch.style.backgroundImage = "";
    if (option) applySwatch(this.swatch, option);
  }

  restore() {
    if (this.mixed) {
      this.setMixed();
      return;
    }
    this.setValue(this.value, true);
  }
}

function applySwatch(element, option) {
  if (option.image) {
    element.classList.add("has-image");
    element.style.backgroundImage = `url("${option.image}")`;
    return;
  }
  if (option.swatch) {
    element.style.setProperty("--swatch", option.swatch);
    return;
  }
  element.classList.add("is-pattern");
}
