import { useRef, useState } from "react";

import {
  AudioLines,
  Headphones,
  Settings,
  History,
  Package,
  Sparkles,
  Menu
} from "lucide-react";

import CustomerPage from "./CustomerPage";
import ManagerPage from "./ManagerPage";
import HistoryPage from "./HistoryPage";
import OrdersPage from "./OrdersPage";

import "./App.css";

function App() {
  const [activePage, setActivePage] = useState("customer");
  const [menuOpen, setMenuOpen] = useState(false);

  const mainRef = useRef(null);

  const navigation = [
    {
      id: "customer",
      label: "Customer Care",
      icon: Headphones
    },
    {
      id: "manager",
      label: "Manager Settings",
      icon: Settings
    },
    {
      id: "history",
      label: "Call History",
      icon: History
    },
    {
      id: "orders",
      label: "Sample Orders",
      icon: Package
    }
  ];

  // ==========================================
  // NAVIGATION + RETURN TO TOP
  // ==========================================

  function handleNavigation(pageId) {
    setActivePage(pageId);
    setMenuOpen(false);

    requestAnimationFrame(() => {
      if (mainRef.current) {
        mainRef.current.scrollTop = 0;
      }

      document.documentElement.scrollTop = 0;
      document.body.scrollTop = 0;
    });
  }

  // ==========================================
  // RENDER ACTIVE PAGE
  // ==========================================

  function renderPage() {
    switch (activePage) {
      case "manager":
        return <ManagerPage />;

      case "history":
        return <HistoryPage />;

      case "orders":
        return <OrdersPage />;

      default:
        return <CustomerPage />;
    }
  }

  return (
    <div className="app-layout">

      {/* SIDEBAR */}

      <aside className={`sidebar ${menuOpen ? "open" : ""}`}>

        <div className="brand">
          <div className="brand-icon">
            <AudioLines size={28} />
          </div>

          <div>
            <h1>
              aria<span>.</span>
            </h1>

            <p>AURA SKINCARE</p>
          </div>
        </div>

        <div className="workspace-label">
          WORKSPACE
        </div>

        <nav className="navigation">
          {navigation.map((item) => {
            const Icon = item.icon;

            return (
              <button
                key={item.id}
                type="button"
                className={`nav-item ${
                  activePage === item.id ? "active" : ""
                }`}
                onClick={() => handleNavigation(item.id)}
              >
                <Icon size={19} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="sidebar-footer">
          <Sparkles size={19} />

          <div>
            <strong>Powered by AI</strong>
            <p>Made for better conversations.</p>
          </div>
        </div>

      </aside>

      {/* MAIN CONTENT */}

      <main
        ref={mainRef}
        className="main-content"
      >

        {/* MOBILE NAVIGATION */}

        <button
          type="button"
          className="mobile-menu"
          aria-label={
            menuOpen
              ? "Close navigation"
              : "Open navigation"
          }
          aria-expanded={menuOpen}
          onClick={() => {
            setMenuOpen((previous) => !previous);
          }}
        >
          <Menu size={23} />
        </button>

        {/* ACTIVE PAGE */}

        <section className="page-content">
          {renderPage()}
        </section>

        {/* FOOTER */}

        <footer className="main-footer">
          Aria · Aura Skincare AI Customer Care
        </footer>

      </main>

    </div>
  );
}

export default App;