declare module 'lucide-react' {
  import * as React from 'react'

  type LucideProps = React.SVGProps<SVGSVGElement> & {
    size?: number | string
    color?: string
    strokeWidth?: number | string
  }
  type Icon = React.ForwardRefExoticComponent<LucideProps, React.RefAttributes<SVGSVGElement>>

  export const Activity: Icon
  export const AlarmClock: Icon
  export const AlertTriangle: Icon
  export const ArrowLeft: Icon
  export const ArrowRight: Icon
  export const ArrowUpDown: Icon
  export const ArrowUpRight: Icon
  export const Award: Icon
  export const BarChart3: Icon
  export const Ban: Icon
  export const Bell: Icon
  export const BellOff: Icon
  export const Box: Icon
  export const Boxes: Icon
  export const Building2: Icon
  export const Cake: Icon
  export const Calendar: Icon
  export const CalendarCheck: Icon
  export const CalendarClock: Icon
  export const CalendarDays: Icon
  export const CalendarRange: Icon
  export const Camera: Icon
  export const Check: Icon
  export const CheckCircle: Icon
  export const CheckCircle2: Icon
  export const ChevronDown: Icon
  export const ChevronLeft: Icon
  export const ChevronRight: Icon
  export const ChevronUp: Icon
  export const ClipboardCheck: Icon
  export const ClipboardList: Icon
  export const Circle: Icon
  export const Clock: Icon
  export const Clock3: Icon
  export const Cog: Icon
  export const Copy: Icon
  export const CreditCard: Icon
  export const Cpu: Icon
  export const Database: Icon
  export const ExternalLink: Icon
  export const Eye: Icon
  export const EyeOff: Icon
  export const Factory: Icon
  export const FileCheck2: Icon
  export const FileDown: Icon
  export const FileSpreadsheet: Icon
  export const FileText: Icon
  export const FileType: Icon
  export const Filter: Icon
  export const FlaskConical: Icon
  export const Globe: Icon
  export const GraduationCap: Icon
  export const GripVertical: Icon
  export const HardDrive: Icon
  export const IndianRupee: Icon
  export const Info: Icon
  export const KeyRound: Icon
  export const Layers: Icon
  export const LayoutDashboard: Icon
  export const Loader2: Icon
  export const Lock: Icon
  export const LogIn: Icon
  export const LogOut: Icon
  export const Mail: Icon
  export const MapPin: Icon
  export const MessageSquare: Icon
  export const Minus: Icon
  export const Moon: Icon
  export const Package: Icon
  export const PackageSearch: Icon
  export const PackageX: Icon
  export const Paperclip: Icon
  export const Pencil: Icon
  export const Play: Icon
  export const Plus: Icon
  export const Power: Icon
  export const PowerOff: Icon
  export const Printer: Icon
  export const ReceiptText: Icon
  export const RefreshCw: Icon
  export const Repeat2: Icon
  export const RotateCcw: Icon
  export const Save: Icon
  export const Search: Icon
  export const Send: Icon
  export const Server: Icon
  export const Settings: Icon
  export const Shield: Icon
  export const ShieldCheck: Icon
  export const ShieldOff: Icon
  export const ShoppingCart: Icon
  export const Sparkles: Icon
  export const Sun: Icon
  export const Tag: Icon
  export const ToggleRight: Icon
  export const Trash2: Icon
  export const TrendingUp: Icon
  export const TriangleAlert: Icon
  export const Truck: Icon
  export const Undo2: Icon
  export const Upload: Icon
  export const User: Icon
  export const UserX: Icon
  export const Users: Icon
  export const Users2: Icon
  export const Warehouse: Icon
  export const WifiOff: Icon
  export const Wrench: Icon
  export const X: Icon
  export const XCircle: Icon
  export const Zap: Icon
  export const ZoomIn: Icon
  export const createLucideIcon: (name: string, iconNode: unknown) => Icon
  export const icons: { [name: string]: Icon }
  const _default: { [name: string]: Icon }
  export default _default
}