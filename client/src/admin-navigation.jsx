import { NavLink } from "react-router-dom";

const sections = [
  ["Overview", "/admin"],
  ["Products", "/admin/products"],
  ["Add product", "/admin/products/new"],
  ["Orders", "/admin/orders"],
  ["Customers", "/admin/customers"],
  ["Support", "/admin/support"],
  ["Promotions", "/admin/promotions"],
  ["Settings", "/admin/settings"],
  ["Operations", "/admin/operations"],
  ["Reports", "/admin/reports"],
];

export default function AdminNavigation() {
  return (
    <nav className="admin-navigation" aria-label="Admin sections">
      {sections.map(([label, path]) => (
        <NavLink key={path} to={path} end className={({ isActive }) => isActive ? "active" : ""}>
          {label}
        </NavLink>
      ))}
    </nav>
  );
}
