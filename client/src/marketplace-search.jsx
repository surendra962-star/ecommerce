import { useState } from "react";
import { useNavigate } from "react-router-dom";
import StoreIcon from "./store-icon.jsx";

export default function MarketplaceSearch({ query, setQuery, search, suggestions }) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const navigate = useNavigate();
  const visible = open && query.trim().length >= 2 && suggestions.length > 0;
  function select(item) {
    setQuery(item.name);
    setOpen(false);
    setActive(-1);
    navigate(`/products/${encodeURIComponent(item.slug)}`);
  }
  function keyDown(event) {
    if (event.key === "Escape") { setOpen(false); setActive(-1); return; }
    if (!visible) return;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      setActive((index) => event.key === "ArrowDown"
        ? (index + 1) % suggestions.length
        : (index <= 0 ? suggestions.length - 1 : index - 1));
    } else if (event.key === "Enter" && active >= 0 && suggestions[active]) {
      event.preventDefault();
      select(suggestions[active]);
    }
  }
  return <form className="search-form marketplace-search" role="search"
    onSubmit={(event) => { setOpen(false); setActive(-1); search(event); }}
    onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) { setOpen(false); setActive(-1); } }}>
    <StoreIcon name="search" size={18} />
    <input role="combobox" aria-label="Search bakery products" aria-expanded={visible}
      aria-controls={visible ? "marketplace-suggestions" : undefined} aria-autocomplete="list"
      aria-activedescendant={visible && active >= 0 ? `suggestion-${active}` : undefined}
      value={query} onFocus={() => setOpen(true)} onKeyDown={keyDown}
      onChange={(event) => { setQuery(event.target.value); setOpen(true); setActive(-1); }}
      placeholder="Search snacks, biscuits and more" />
    <button type="submit" aria-label="Search products">Search</button>
    {visible && <div className="search-dropdown" id="marketplace-suggestions" role="listbox" aria-label="Product suggestions">
      {suggestions.map((item, index) => <div key={item.slug} id={`suggestion-${index}`} role="option"
        aria-selected={active === index} className={active === index ? "active" : ""}
        onMouseDown={(event) => event.preventDefault()} onClick={() => select(item)}>
        <strong>{item.name}</strong><small>{item.category}</small>
      </div>)}
      <button type="submit" className="search-all" onMouseDown={(event) => event.preventDefault()}>View all results for “{query}”</button>
    </div>}
  </form>;
}
