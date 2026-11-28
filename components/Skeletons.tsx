// Grey placeholders shown while a page or photo loads.
export function ItemSkeleton() {
  return (
    <main id="main" className="wrap item-page" aria-busy="true" aria-label="טוען את הפריט">
      <div className="sk sk-line" style={{ width: 260, marginBlock: '18px 14px' }} />
      <div className="sk sk-gallery" />
      <div className="item-grid">
        <div className="item-main">
          <div className="sk sk-title" />
          <div className="sk sk-line" style={{ width: '45%' }} />
          <div className="sk sk-owner" />
          <div className="sk-facts">{[0, 1, 2, 3].map(i => <div key={i} className="sk sk-fact" />)}</div>
          <div className="sk sk-line" style={{ width: '30%', height: 22, marginTop: 28 }} />
          {[0, 1, 2].map(i => <div key={i} className="sk sk-review" />)}
        </div>
        <aside className="book"><div className="sk sk-book" /></aside>
      </div>
    </main>
  );
}

export function CardSkeleton() {
  return (
    <li className="rail-item" aria-hidden="true">
      <div className="card sk-card">
        <div className="sk sk-media" />
        <div className="card-body">
          <div className="sk sk-line" style={{ width: '85%' }} />
          <div className="sk sk-line" style={{ width: '55%' }} />
          <div className="sk sk-line" style={{ width: '35%', marginTop: 10 }} />
        </div>
      </div>
    </li>
  );
}

export function OwnerSkeleton() {
  return (
    <main id="main" className="wrap item-page owner-page" aria-busy="true" aria-label="טוען את הפרופיל">
      <div className="sk sk-line" style={{ width: 220, marginBlock: '18px 14px' }} />
      <div className="owner-grid">
        <div className="sk sk-book" style={{ height: 420 }} />
        <div>
          <div className="sk sk-line" style={{ width: '40%', height: 24 }} />
          <ul className="owner-items">{[0, 1, 2].map(i => <CardSkeleton key={i} />)}</ul>
        </div>
      </div>
    </main>
  );
}
