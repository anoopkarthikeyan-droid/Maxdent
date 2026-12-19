import { NavLink } from "react-router-dom"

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

export default function Sidebar() {
  return (
    <aside className="app-sidebar">
      <div className="app-sidebar-brand">
        <span className="app-sidebar-kicker">Masters</span>
        <span className="app-sidebar-title">Control Panel</span>
      </div>
      <nav className="app-sidebar-nav">
        {navGroups.map((group) => (
          <div key={group.title} className="app-nav-group">
            <p className="app-nav-group-title">{group.title}</p>
            {group.items.map((item) => (
              <NavLink
                key={`${group.title}-${item.to}`}
                to={item.to}
                className={({ isActive }) =>
                  `app-nav-link${isActive ? " is-active" : ""}`
                }
              >
                {item.label}
              </NavLink>
            ))}
          </div>
        ))}
      </nav>
    </aside>
  )
}
