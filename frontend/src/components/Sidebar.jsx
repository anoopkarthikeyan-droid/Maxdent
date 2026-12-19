import { useEffect, useState } from "react"
import { NavLink, useLocation } from "react-router-dom"
import "./Sidebar.css"

const navGroups = [
  {
    title: "Geography",
    items: [
      { to: "/currencies", label: "Currency" },
      { to: "/countries", label: "Country" },
      { to: "/states", label: "State" },
      { to: "/taxes", label: "Tax" },
      { to: "/districts", label: "District" },
      { to: "/zones", label: "Zone" },
      { to: "/regions", label: "Region" },
      { to: "/routes", label: "Route" },
      { to: "/places", label: "Place" },
    ],
  },
  {
    title: "Organization",
    items: [
      { to: "/sections", label: "Section" },
      { to: "/companies", label: "Company" },
      { to: "/branch-types", label: "Branch Type" },
      { to: "/branches", label: "Branch" },
      { to: "/customers", label: "Customer" },
      { to: "/distributions", label: "Distribution" },
      { to: "/tray-work-distributions", label: "Tray Work Distribution" },
    ],
  },
  {
    title: "Work Master",
    items: [
      { to: "/works", label: "Work" },
      { to: "/tray-works", label: "Tray Work" },
      { to: "/activities", label: "Activities" },
      { to: "/quality-types", label: "Quality Type" },
      { to: "/accessories", label: "Accessories" },
      { to: "/distributions", label: "Distribution" },
      { to: "/tray-work-distributions", label: "Tray Work Distribution" },
    ],
  },
  {
    title: "Aligner Section",
    items: [
      { to: "/schedulers", label: "Study" },
      { to: "/case-studies", label: "Case Study Data Collection" },
      { to: "/cad-case-studies", label: "Case Study" },
      { to: "/client-section", label: "Finalised Cases" },
      { to: "/finance-approvals", label: "Finance Approval" },
      { to: "/aligner-work-schedulers", label: "Aligner Work Scheduler" },
    ],
  },
  {
    title: "Production",
    items: [
      { to: "/work-schedulers", label: "Work Scheduler" },
      { to: "/work-scheduler-status", label: "Work Scheduler Status" },
      { to: "/schedule-print", label: "Schedule Print" },
      { to: "/bill-status", label: "Bill Status" },
    ],
  },
]

function pathMatches(pathname, to) {
  return pathname === to || pathname.startsWith(`${to}/`)
}

function groupsForPath(pathname) {
  return navGroups
    .filter((group) => group.items.some((item) => pathMatches(pathname, item.to)))
    .map((group) => group.title)
}

export default function Sidebar() {
  const location = useLocation()
  const currentGroups = groupsForPath(location.pathname)
  const [openGroups, setOpenGroups] = useState(() => new Set(currentGroups))

  useEffect(() => {
    if (!currentGroups.length) return
    setOpenGroups((prev) => {
      const next = new Set(prev)
      currentGroups.forEach((title) => next.add(title))
      return next
    })
  }, [location.pathname])

  function toggleGroup(title) {
    setOpenGroups((prev) => {
      const next = new Set(prev)
      if (next.has(title)) next.delete(title)
      else next.add(title)
      return next
    })
  }

  return (
    <aside className="app-sidebar">
      <div className="app-sidebar-brand">
        <span className="app-sidebar-kicker">Masters</span>
        <span className="app-sidebar-title">Control Panel</span>
      </div>
      <nav className="app-sidebar-nav">
        {navGroups.map((group) => {
          const open = openGroups.has(group.title)
          return (
            <div
              key={group.title}
              className={`app-nav-group${open ? " is-open" : ""}`}
            >
              <button
                type="button"
                className="app-nav-group-toggle"
                aria-expanded={open}
                onClick={() => toggleGroup(group.title)}
              >
                <span className="app-nav-group-title">{group.title}</span>
                <span className="app-nav-group-chevron" aria-hidden="true">
                  <svg viewBox="0 0 20 20" width="16" height="16" focusable="false">
                    <path
                      d="M4.4 6.3 8.1 10 4.4 13.7"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.7"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                    <path
                      d="M9.3 6.3 13 10 9.3 13.7"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.7"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                </span>
              </button>
              {open
                ? group.items.map((item) => (
                    <NavLink
                      key={`${group.title}-${item.to}`}
                      to={item.to}
                      className={({ isActive }) =>
                        `app-nav-link${isActive ? " is-active" : ""}`
                      }
                    >
                      {item.label}
                    </NavLink>
                  ))
                : null}
            </div>
          )
        })}
      </nav>
    </aside>
  )
}
