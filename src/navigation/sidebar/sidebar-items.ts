import {
  Activity,
  BellRing,
  Calendar,
  CheckSquare,
  Fingerprint,
  Kanban,
  LayoutDashboard,
  Lock,
  type LucideIcon,
  Mail,
  MessageSquare,
  Package,
  Radio,
  ReceiptText,
  SquareArrowUpRight,
  UserRound,
  Users,
} from "lucide-react";

export type NavBadge = "new" | "updated" | "soon";

export interface NavSubItem {
  id: string;
  title: string;
  url: string;
  icon?: LucideIcon;
  badge?: NavBadge;
  disabled?: boolean;
  newTab?: boolean;
}

interface NavItemBase {
  id: string;
  title: string;
  icon?: LucideIcon;
  badge?: NavBadge;
  disabled?: boolean;
  newTab?: boolean;
}

export interface NavMainLinkItem extends NavItemBase {
  url: string;
  subItems?: never;
}

export interface NavMainParentItem extends NavItemBase {
  subItems: NavSubItem[];
}

export type NavMainItem = NavMainLinkItem | NavMainParentItem;

export interface NavGroup {
  id: number;
  label?: string;
  items: NavMainItem[];
}

export const sidebarItems: NavGroup[] = [
  {
    id: 0,
    label: "Bridge Monitoring",
    items: [
      {
        id: "bridge-shm",
        title: "Live Bridge Twin",
        url: "/dashboard/bridge-shm",
        icon: Activity,
      },
      {
        id: "bridge-shm-nodes",
        title: "Sensor Nodes",
        url: "/dashboard/bridge-shm#sensor-nodes",
        icon: Radio,
      },
      {
        id: "bridge-shm-alerts",
        title: "Alert History",
        url: "/dashboard/bridge-shm#alert-history",
        icon: BellRing,
      },
    ],
  },
  {
    id: 1,
    label: "Template",
    items: [
      {
        id: "template-dashboards",
        title: "Dashboards",
        icon: LayoutDashboard,
        subItems: [
          { id: "default", title: "Default", url: "/dashboard/default" },
          { id: "crm", title: "CRM", url: "/dashboard/crm" },
          { id: "finance", title: "Finance", url: "/dashboard/finance" },
          { id: "analytics", title: "Analytics", url: "/dashboard/analytics" },
          { id: "productivity", title: "Productivity", url: "/dashboard/productivity" },
          { id: "ecommerce", title: "E-commerce", url: "/dashboard/ecommerce" },
          { id: "academy", title: "Academy", url: "/dashboard/academy" },
          { id: "logistics", title: "Logistics", url: "/dashboard/logistics" },
          { id: "infrastructure", title: "Infrastructure", url: "/dashboard/infrastructure" },
          { id: "file-manager", title: "File Manager", url: "/dashboard/file-manager" },
          { id: "patient-monitoring", title: "Patient Monitoring", url: "/dashboard/patient-monitoring" },
          { id: "crypto", title: "Crypto", url: "/dashboard/crypto", badge: "new" },
          { id: "healthcare", title: "Healthcare", url: "/dashboard/coming-soon", badge: "soon", disabled: true },
          { id: "pos", title: "POS", url: "/dashboard/coming-soon", badge: "soon", disabled: true },
          { id: "hr", title: "HR", url: "/dashboard/hr", badge: "new" },
          { id: "restaurant", title: "Restaurant", url: "/dashboard/coming-soon", badge: "soon", disabled: true },
          { id: "hotel", title: "Hotel", url: "/dashboard/coming-soon", badge: "soon", disabled: true },
        ],
      },
    ],
  },
  {
    id: 2,
    label: "Pages",
    items: [
      {
        id: "products",
        title: "Products",
        url: "/dashboard/products",
        icon: Package,
        badge: "new",
      },
      {
        id: "email",
        title: "Email",
        url: "/dashboard/mail",
        icon: Mail,
      },
      {
        id: "chat",
        title: "Chat",
        url: "/dashboard/chat",
        icon: MessageSquare,
      },
      {
        id: "calendar",
        title: "Calendar",
        url: "/dashboard/calendar",
        icon: Calendar,
      },
      {
        id: "kanban",
        title: "Kanban",
        url: "/dashboard/kanban",
        icon: Kanban,
        badge: "updated",
      },
      {
        id: "tasks",
        title: "Tasks",
        url: "/dashboard/tasks",
        icon: CheckSquare,
      },
      {
        id: "invoice",
        title: "Invoice",
        url: "/dashboard/invoice",
        icon: ReceiptText,
      },
      {
        id: "profile",
        title: "Profile",
        url: "/dashboard/profile",
        icon: UserRound,
      },
      {
        id: "users",
        title: "Users",
        url: "/dashboard/users",
        icon: Users,
      },
      {
        id: "roles",
        title: "Roles",
        url: "/dashboard/roles",
        icon: Lock,
      },
      {
        id: "authentication",
        title: "Authentication",
        icon: Fingerprint,
        subItems: [
          { id: "auth-login-v1", title: "Login v1", url: "/auth/v1/login", newTab: true },
          { id: "auth-login-v2", title: "Login v2", url: "/auth/v2/login", newTab: true },
          { id: "auth-register-v1", title: "Register v1", url: "/auth/v1/register", newTab: true },
          { id: "auth-register-v2", title: "Register v2", url: "/auth/v2/register", newTab: true },
        ],
      },
    ],
  },
  {
    id: 3,
    label: "Legacy",
    items: [
      {
        id: "legacy-dashboards",
        title: "Dashboards",
        subItems: [
          { id: "legacy-default", title: "Default V1", url: "/dashboard/default-v1" },
          { id: "legacy-crm", title: "CRM V1", url: "/dashboard/crm-v1" },
          { id: "legacy-finance", title: "Finance V1", url: "/dashboard/finance-v1" },
          { id: "legacy-analytics", title: "Analytics V1", url: "/dashboard/analytics-v1" },
        ],
      },
    ],
  },
  {
    id: 4,
    label: "Misc",
    items: [
      {
        id: "others",
        title: "Others",
        url: "/dashboard/coming-soon",
        icon: SquareArrowUpRight,
        badge: "soon",
        disabled: true,
      },
    ],
  },
];
