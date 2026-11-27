// 4Rent date picker — accessible, RTL, range-capable.
// Month + year selects jump straight to that month's calendar.
(function () {
  const MONTHS = ['ינואר', 'פברואר', 'מרץ', 'אפריל', 'מאי', 'יוני', 'יולי', 'אוגוסט', 'ספטמבר', 'אוקטובר', 'נובמבר', 'דצמבר'];
  const DAYS = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת'];
  const DAYS_SHORT = ['א׳', 'ב׳', 'ג׳', 'ד׳', 'ה׳', 'ו׳', 'ש׳'];

  const startOfDay = d => new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
  const same = (a, b) => a && b && a.getTime() === b.getTime();
  const short = d => `${d.getDate()}.${d.getMonth() + 1}`;
  const long = d => `יום ${DAYS[d.getDay()]}, ${d.getDate()} ב${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
  let uid = 0;

  class DatePicker {
    constructor(trigger, opts = {}) {
      this.trigger = trigger;
      this.valueEl = opts.valueEl || trigger;
      this.placeholder = opts.placeholder || 'בחירת תאריכים';
      this.range = opts.range !== false;
      this.onChange = opts.onChange || (() => {});
      this.min = startOfDay(opts.min || new Date());
      this.maxYear = this.min.getFullYear() + 2;
      this.start = null; this.end = null; this.hover = null;
      this.view = new Date(this.min.getFullYear(), this.min.getMonth(), 1);
      this.focusDate = this.min;
      this.id = 'dp' + (++uid);
      this.build();
      trigger.setAttribute('aria-expanded', 'false');
      trigger.setAttribute('aria-controls', this.id);
      trigger.addEventListener('click', () => (this.isOpen ? this.close() : this.open()));
    }

    build() {
      const el = document.createElement('div');
      el.className = 'dp';
      el.id = this.id;
      el.setAttribute('role', 'dialog');
      el.setAttribute('aria-label', this.range ? 'בחירת תאריכי השכרה' : 'בחירת תאריך');
      el.hidden = true;
      const yearOpts = [];
      for (let y = this.min.getFullYear(); y <= this.maxYear; y++) yearOpts.push(`<option value="${y}">${y}</option>`);
      el.innerHTML = `
        <div class="dp-grab" aria-hidden="true"></div>
        <div class="dp-head">
          <button type="button" class="dp-nav" data-nav="-1" aria-label="החודש הקודם"><svg aria-hidden="true"><use href="#i-chev-r"/></svg></button>
          <div class="dp-selects">
            <label class="sr-only" for="${this.id}m">חודש</label>
            <select id="${this.id}m" class="dp-month">${MONTHS.map((m, i) => `<option value="${i}">${m}</option>`).join('')}</select>
            <label class="sr-only" for="${this.id}y">שנה</label>
            <select id="${this.id}y" class="dp-year">${yearOpts.join('')}</select>
          </div>
          <button type="button" class="dp-nav" data-nav="1" aria-label="החודש הבא"><svg aria-hidden="true"><use href="#i-chev-l"/></svg></button>
        </div>
        <p class="dp-hint" aria-live="polite"></p>
        <table class="dp-grid" role="grid">
          <thead><tr>${DAYS_SHORT.map((d, i) => `<th scope="col" abbr="${DAYS[i]}">${d}</th>`).join('')}</tr></thead>
          <tbody></tbody>
        </table>
        <div class="dp-foot">
          <span class="dp-summary"></span>
          <button type="button" class="dp-clear">ניקוי</button>
          <button type="button" class="dp-done">אישור</button>
        </div>`;
      this.el = el;
      this.monthSel = el.querySelector('.dp-month');
      this.yearSel = el.querySelector('.dp-year');
      this.tbody = el.querySelector('tbody');
      this.hint = el.querySelector('.dp-hint');
      this.summary = el.querySelector('.dp-summary');

      el.querySelectorAll('.dp-nav').forEach(b => b.addEventListener('click', () => this.shiftMonth(+b.dataset.nav)));
      const jump = () => { this.view = new Date(+this.yearSel.value, +this.monthSel.value, 1); this.clampView(); this.focusDate = this.firstSelectable(); this.render(); };
      this.monthSel.addEventListener('change', jump);
      this.yearSel.addEventListener('change', jump);
      el.querySelector('.dp-clear').addEventListener('click', () => { this.start = this.end = null; this.render(); this.emit(); });
      el.querySelector('.dp-done').addEventListener('click', () => this.close(true));
      this.tbody.addEventListener('click', e => { const b = e.target.closest('button[data-t]'); if (b) this.pick(new Date(+b.dataset.t)); });
      this.tbody.addEventListener('keydown', e => this.onKey(e));
      this.tbody.addEventListener('mouseover', e => {
        const b = e.target.closest('button[data-t]');
        if (this.range && this.start && !this.end && b) { this.hover = new Date(+b.dataset.t); this.paintRange(); }
      });
      el.addEventListener('keydown', e => { if (e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); this.close(true); } });

      this.reposition = this.reposition.bind(this);
      this.outside = e => { if (!this.el.contains(e.target) && !this.trigger.contains(e.target)) this.close(); };
    }

    clampView() {
      const minView = new Date(this.min.getFullYear(), this.min.getMonth(), 1);
      if (this.view < minView) this.view = minView;
      const maxView = new Date(this.maxYear, 11, 1);
      if (this.view > maxView) this.view = maxView;
    }
    firstSelectable() {
      const first = new Date(this.view.getFullYear(), this.view.getMonth(), 1);
      return first < this.min ? this.min : first;
    }
    shiftMonth(n, keepFocusDay) {
      this.view = new Date(this.view.getFullYear(), this.view.getMonth() + n, 1);
      this.clampView();
      if (keepFocusDay) {
        const last = new Date(this.view.getFullYear(), this.view.getMonth() + 1, 0).getDate();
        let d = new Date(this.view.getFullYear(), this.view.getMonth(), Math.min(this.focusDate.getDate(), last));
        this.focusDate = d < this.min ? this.min : d;
      } else this.focusDate = this.firstSelectable();
      this.render();
    }

    open() {
      if (this.isOpen) return;
      this.isOpen = true;
      (this.trigger.closest('dialog') || document.body).appendChild(this.el);
      if (this.start) { this.view = new Date(this.start.getFullYear(), this.start.getMonth(), 1); this.focusDate = this.start; }
      this.el.hidden = false;
      this.trigger.setAttribute('aria-expanded', 'true');
      this.render();
      // Prefer opening below the field: scroll the page a little if needed.
      if (window.innerWidth >= 600 && !this.trigger.closest('dialog')) {
        const r = this.trigger.getBoundingClientRect();
        const overflow = r.bottom + 8 + this.el.offsetHeight + 12 - window.innerHeight;
        if (overflow > 0) window.scrollBy({ top: overflow, behavior: 'instant' });
      }
      this.reposition();
      window.addEventListener('scroll', this.reposition, true);
      window.addEventListener('resize', this.reposition);
      setTimeout(() => document.addEventListener('pointerdown', this.outside), 0);
      this.focusDay();
    }
    close(returnFocus) {
      if (!this.isOpen) return;
      this.isOpen = false; this.hover = null;
      this.el.hidden = true;
      this.trigger.setAttribute('aria-expanded', 'false');
      window.removeEventListener('scroll', this.reposition, true);
      window.removeEventListener('resize', this.reposition);
      document.removeEventListener('pointerdown', this.outside);
      if (returnFocus) this.trigger.focus();
    }
    reposition() {
      if (!this.isOpen) return;
      const s = this.el.style;
      if (window.innerWidth < 600) { s.top = s.right = s.left = ''; this.el.classList.add('dp-sheet'); return; }
      this.el.classList.remove('dp-sheet');
      const r = this.trigger.getBoundingClientRect();
      const w = this.el.offsetWidth, h = this.el.offsetHeight;
      let top = r.bottom + 8;
      if (top + h > window.innerHeight - 8 && r.top - h - 8 > 8) top = r.top - h - 8;
      top = Math.max(8, Math.min(top, window.innerHeight - h - 8));
      let right = window.innerWidth - r.right;
      right = Math.max(8, Math.min(right, window.innerWidth - w - 8));
      s.top = top + 'px'; s.right = right + 'px'; s.left = 'auto';
    }

    pick(d) {
      if (d < this.min) return;
      this.focusDate = d;
      if (!this.range) { this.start = d; this.end = null; this.render(); this.emit(); this.close(true); return; }
      if (!this.start || this.end || d < this.start) { this.start = d; this.end = null; }
      else this.end = d;
      this.hover = null;
      this.render();
      this.focusDay();
      this.emit();
    }
    onKey(e) {
      const map = { ArrowRight: -1, ArrowLeft: 1, ArrowUp: -7, ArrowDown: 7 }; // RTL: left = later
      let d = null;
      if (e.key in map) d = addDays(this.focusDate, map[e.key]);
      else if (e.key === 'Home') d = addDays(this.focusDate, -this.focusDate.getDay());
      else if (e.key === 'End') d = addDays(this.focusDate, 6 - this.focusDate.getDay());
      else if (e.key === 'PageUp' || e.key === 'PageDown') {
        e.preventDefault();
        this.shiftMonth(e.key === 'PageUp' ? -1 : 1, true); this.focusDay(); return;
      } else return;
      e.preventDefault();
      if (d < this.min) d = this.min;
      if (d.getFullYear() > this.maxYear) return;
      this.focusDate = d;
      if (d.getMonth() !== this.view.getMonth() || d.getFullYear() !== this.view.getFullYear()) this.view = new Date(d.getFullYear(), d.getMonth(), 1);
      if (this.range && this.start && !this.end) this.hover = d;
      this.render(); this.focusDay();
    }
    focusDay() {
      const b = this.tbody.querySelector('button[tabindex="0"]');
      b && b.focus({ preventScroll: true });
    }

    render() {
      const y = this.view.getFullYear(), m = this.view.getMonth();
      this.monthSel.value = m; this.yearSel.value = y;
      [...this.monthSel.options].forEach(o => { o.disabled = y === this.min.getFullYear() && +o.value < this.min.getMonth(); });
      this.el.querySelector('[data-nav="-1"]').disabled = y === this.min.getFullYear() && m === this.min.getMonth();
      this.el.querySelector('[data-nav="1"]').disabled = y === this.maxYear && m === 11;

      const first = new Date(y, m, 1), daysIn = new Date(y, m + 1, 0).getDate();
      const today = startOfDay(new Date());
      if (this.focusDate.getMonth() !== m || this.focusDate.getFullYear() !== y) this.focusDate = this.firstSelectable();
      let html = '<tr>', col = 0;
      for (let i = 0; i < first.getDay(); i++, col++) html += '<td role="gridcell"></td>';
      for (let day = 1; day <= daysIn; day++, col++) {
        if (col && col % 7 === 0) html += '</tr><tr>';
        const d = new Date(y, m, day), t = d.getTime();
        const past = d < this.min;
        const cls = ['dp-day'];
        if (same(d, today)) cls.push('is-today');
        if (same(d, this.start)) cls.push('is-start');
        if (same(d, this.end)) cls.push('is-end');
        const selected = same(d, this.start) || same(d, this.end);
        let label = long(d);
        if (same(d, today)) label += ', היום';
        if (same(d, this.start)) label += this.range ? ', תאריך התחלה' : ', נבחר';
        if (same(d, this.end)) label += ', תאריך סיום';
        if (past) label += ', לא זמין';
        html += `<td role="gridcell" aria-selected="${selected}"><button type="button" class="${cls.join(' ')}" data-t="${t}" tabindex="${same(d, this.focusDate) ? 0 : -1}" aria-label="${label}"${past ? ' aria-disabled="true"' : ''}>${day}</button></td>`;
      }
      while (col % 7) { html += '<td role="gridcell"></td>'; col++; }
      this.tbody.innerHTML = html + '</tr>';
      this.paintRange();

      if (!this.range) this.hint.textContent = 'בחרו תאריך';
      else if (!this.start) this.hint.textContent = 'בחרו תאריך התחלה';
      else if (!this.end) this.hint.textContent = 'עכשיו בחרו תאריך סיום';
      else this.hint.textContent = 'התאריכים נבחרו. אפשר ללחוץ ״אישור״';
      const n = this.days();
      this.summary.textContent = this.start ? (this.end ? `${short(this.start)} – ${short(this.end)} · ${n} ימים` : `מ-${short(this.start)}`) : '';
    }
    paintRange() {
      const a = this.start, b = this.end || this.hover;
      this.tbody.querySelectorAll('button[data-t]').forEach(btn => {
        const t = +btn.dataset.t;
        btn.classList.toggle('in-range', !!(a && b && t > a.getTime() && t < b.getTime()));
        btn.classList.toggle('is-preview-end', !!(a && !this.end && this.hover && t === this.hover.getTime() && t > a.getTime()));
      });
    }

    days() { return this.start && this.end ? Math.round((this.end - this.start) / 864e5) + 1 : (this.start ? 1 : 0); }
    text() {
      if (!this.start) return '';
      if (!this.range || !this.end) return short(this.start);
      return `${short(this.start)} – ${short(this.end)}`;
    }
    emit() {
      this.valueEl.textContent = this.text() || this.placeholder;
      this.valueEl.classList.toggle('has-value', !!this.start);
      this.onChange(this);
    }
    set(start, end) { this.start = start; this.end = end; this.emit(); }
  }

  window.DatePicker = DatePicker;
})();
