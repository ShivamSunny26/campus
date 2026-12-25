import { useCallback, useEffect, useState, type ReactNode } from "react";
import {
  Activity, ArrowLeft, Ban, BookOpen, CheckCircle2, ChevronLeft, ChevronRight,
  CircleAlert, ClipboardList, LayoutDashboard, LoaderCircle, LogOut, Package,
  RefreshCw, Search, Shield, ShieldCheck, ShoppingBag, Users, XCircle
} from "lucide-react";
import { adminApi, type AdminAuditEvent, type AdminListing, type AdminOverview, type AdminPage, type AdminReport, type AdminUser } from "../../api";
import type { User } from "../../types";
import "./admin.css";

type Section = "overview" | "users" | "listings" | "reports" | "audit";

const sections: { id: Section; label: string; icon: typeof LayoutDashboard }[] = [
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  { id: "users", label: "Users", icon: Users },
  { id: "listings", label: "Listings", icon: ShoppingBag },
  { id: "reports", label: "Reports", icon: CircleAlert },
  { id: "audit", label: "Audit logs", icon: ClipboardList }
];

function dateLabel(value: string) {
  return new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
}

function AdminDashboard({ user, onLogout, onBack }: { user: User; onLogout: () => void; onBack: () => void }) {
  const [section, setSection] = useState<Section>("overview");
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [users, setUsers] = useState<AdminPage<AdminUser> | null>(null);
  const [listings, setListings] = useState<AdminPage<AdminListing> | null>(null);
  const [reports, setReports] = useState<AdminPage<AdminReport> | null>(null);
  const [audit, setAudit] = useState<AdminPage<AdminAuditEvent> | null>(null);
  const [search, setSearch] = useState("");
  const [listingFilter, setListingFilter] = useState("");
  const [reportFilter, setReportFilter] = useState("");
  const [offset, setOffset] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async (target: Section = section, nextOffset = 0) => {
    setLoading(true);
    setError("");
    try {
      if (target === "overview") setOverview(await adminApi.overview());
      if (target === "users") setUsers(await adminApi.users(search, nextOffset));
      if (target === "listings") setListings(await adminApi.listings(listingFilter, search, nextOffset));
      if (target === "reports") setReports(await adminApi.reports(reportFilter, nextOffset));
      if (target === "audit") setAudit(await adminApi.auditLogs(nextOffset));
      setOffset(nextOffset);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Unable to load admin data.");
    } finally {
      setLoading(false);
    }
  }, [section, search, listingFilter, reportFilter]);

  useEffect(() => { void load(section, 0); }, [section, load]);

  async function runAction(action: () => Promise<unknown>, success: string) {
    setNotice("");
    setError("");
    try {
      await action();
      setNotice(success);
      await load(section, offset);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The action could not be completed.");
    }
  }

  const title = sections.find(item => item.id === section)?.label ?? "Overview";
  const total = section === "users" ? users?.total : section === "listings" ? listings?.total : section === "reports" ? reports?.total : section === "audit" ? audit?.total : 0;
  const pageSize = section === "audit" ? 30 : 25;

  return <div className="admin-shell">
    <aside className="admin-sidebar">
      <a className="admin-brand" href="/"><span className="admin-brand-mark"><ShoppingBag size={19} /></span><span>campus<span>hustle</span><small>ADMIN CONSOLE</small></span></a>
      <div className="admin-workspace-label">WORKSPACE</div>
      <nav className="admin-nav" aria-label="Admin navigation">
        {sections.map(item => <button key={item.id} className={section === item.id ? "admin-nav-item active" : "admin-nav-item"} onClick={() => { setOffset(0); setSection(item.id); }}>
          <item.icon size={17} /><span>{item.label}</span>{item.id === "reports" && overview?.open_reports ? <b>{overview.open_reports}</b> : null}
        </button>)}
      </nav>
      <div className="admin-sidebar-bottom">
        <div className="admin-secure-note"><ShieldCheck size={16} /><span>Administrator access<br /><small>Actions are audit logged</small></span></div>
        <button className="admin-sidebar-link" onClick={onBack}><ArrowLeft size={16} /> Back to marketplace</button>
        <button className="admin-sidebar-link logout" onClick={onLogout}><LogOut size={16} /> Sign out</button>
      </div>
    </aside>

    <main className="admin-main">
      <header className="admin-topbar">
        <div><div className="admin-breadcrumb">CAMPUS HUSTLE <span>/</span> ADMIN</div><h1>{title}</h1></div>
        <div className="admin-top-user"><span className="admin-avatar">{user.full_name.split(/\s+/).map(x => x[0]).slice(0, 2).join("").toUpperCase()}</span><span><strong>{user.full_name}</strong><small>Administrator</small></span><button title="Refresh data" onClick={() => void load()}><RefreshCw size={16} /></button></div>
      </header>

      {(error || notice) && <div className={error ? "admin-alert error" : "admin-alert success"}>{error ? <CircleAlert size={17} /> : <CheckCircle2 size={17} />}{error || notice}<button onClick={() => { setError(""); setNotice(""); }}><XCircle size={16} /></button></div>}

      {loading && !overview && section === "overview" ? <div className="admin-loading"><LoaderCircle className="spin" /> Loading overview...</div> : null}
      {section === "overview" && overview && <section className="admin-content">
        <div className="admin-welcome"><div><span className="admin-eyebrow">PLATFORM PULSE</span><h2>Good to see you, {user.full_name.split(" ")[0]}.</h2><p>Here is what is happening across your campus marketplace.</p></div><div className="welcome-icon"><Activity size={28} /></div></div>
        <div className="admin-stat-grid">
          <StatCard icon={<Users />} label="Total users" value={overview.total_users} detail={\`\${overview.active_users} active accounts\`} />
          <StatCard icon={<ShoppingBag />} label="All listings" value={overview.total_listings} detail={\`\${overview.active_listings} currently active\`} />
          <StatCard icon={<CircleAlert />} label="Open reports" value={overview.open_reports} detail={\`\${overview.total_reports} reports received\`} warning={overview.open_reports > 0} />
          <StatCard icon={<Shield />} label="Active users" value={overview.active_users} detail="Accounts currently able to sign in" />
        </div>
        <div className="admin-overview-bottom">
          <div className="admin-panel"><div className="admin-panel-heading"><div><h3>Administration</h3><p>Manage the marketplace from one place.</p></div></div>
            <div className="admin-quick-grid">
              <QuickLink icon={<Users />} title="Manage users" text="Review accounts and access status" onClick={() => setSection("users")} />
              <QuickLink icon={<Package />} title="Moderate listings" text="Review active and removed items" onClick={() => setSection("listings")} />
              <QuickLink icon={<CircleAlert />} title="Review reports" text="Process submitted safety reports" onClick={() => setSection("reports")} />
              <QuickLink icon={<ClipboardList />} title="Audit activity" text="Inspect administrative actions" onClick={() => setSection("audit")} />
            </div>
          </div>
          <div className="admin-panel admin-policy"><div className="policy-icon"><ShieldCheck size={20} /></div><h3>Platform safety</h3><p>Use account restrictions and listing moderation carefully. Every change made through this console is recorded for accountability.</p><span><CheckCircle2 size={14} /> Role-protected admin APIs</span></div>
        </div>
      </section>}

      {section === "users" && <section className="admin-content">
        <div className="admin-section-intro"><div><h2>User management</h2><p>Review member accounts and manage access to Campus Hustle.</p></div><span className="admin-total">{users?.total ?? "—"} members</span></div>
        <div className="admin-toolbar"><div className="admin-search"><Search size={16} /><input value={search} onChange={e => setSearch(e.target.value)} onKeyDown={e => { if (e.key === "Enter") void load("users", 0); }} placeholder="Search name, email or campus" /></div><button className="admin-action-button" onClick={() => void load("users", 0)}>Search</button></div>
        <div className="admin-table-wrap"><table className="admin-table"><thead><tr><th>Member</th><th>Campus</th><th>Role</th><th>Account status</th><th>Joined</th><th>Actions</th></tr></thead><tbody>
          {users?.items.map(member => <tr key={member.id}><td><strong>{member.full_name}</strong><small>{member.email}</small></td><td>{member.campus_name}</td><td><span className="admin-role">{member.role}</span></td><td><StatusPill status={member.is_banned ? "banned" : member.is_active ? "active" : "inactive"} /></td><td>{dateLabel(member.created_at)}</td><td><div className="admin-row-actions">
            <button disabled={member.id === user.id} onClick={() => void runAction(() => adminApi.updateUser(member.id, { is_banned: !member.is_banned }), member.is_banned ? "Account unbanned." : "Account banned.")}>{member.is_banned ? "Unban" : "Ban"}</button>
            <button disabled={member.id === user.id || member.is_banned} onClick={() => void runAction(() => adminApi.updateUser(member.id, { is_active: !member.is_active }), member.is_active ? "Account deactivated." : "Account activated.")}>{member.is_active ? "Deactivate" : "Activate"}</button>
          </div></td></tr>)}
          {!users?.items.length && <EmptyRow columns={6} text="No user records found." />}
        </tbody></table></div>
      </section>}

      {section === "listings" && <section className="admin-content">
        <div className="admin-section-intro"><div><h2>Listing moderation</h2><p>Review marketplace listings and remove content that violates policy.</p></div><span className="admin-total">{listings?.total ?? "—"} listings</span></div>
        <div className="admin-toolbar"><div className="admin-search"><Search size={16} /><input value={search} onChange={e => setSearch(e.target.value)} onKeyDown={e => { if (e.key === "Enter") void load("listings", 0); }} placeholder="Search title, description or seller" /></div><select value={listingFilter} onChange={e => { setListingFilter(e.target.value); setOffset(0); }}><option value="">All statuses</option><option value="active">Active</option><option value="deleted">Removed</option></select><button className="admin-action-button" onClick={() => void load("listings", 0)}>Search</button></div>
        <div className="admin-table-wrap"><table className="admin-table"><thead><tr><th>Listing</th><th>Seller</th><th>Price</th><th>Status</th><th>Created</th><th>Action</th></tr></thead><tbody>
          {listings?.items.map(item => <tr key={item.id}><td><strong>{item.title}</strong><small>{item.category} · Qty {item.quantity}</small></td><td><strong>{item.seller_name}</strong><small>{item.seller_email}</small></td><td>₹{Number(item.price).toLocaleString("en-IN")}</td><td><StatusPill status={item.status} /></td><td>{dateLabel(item.created_at)}</td><td><button className="admin-text-action" onClick={() => void runAction(() => adminApi.updateListing(item.id, item.status === "active" ? "deleted" : "active"), item.status === "active" ? "Listing removed." : "Listing restored.")}>{item.status === "active" ? "Remove" : "Restore"}</button></td></tr>)}
          {!listings?.items.length && <EmptyRow columns={6} text="No listings found for this filter." />}
        </tbody></table></div>
      </section>}

      {section === "reports" && <section className="admin-content">
        <div className="admin-section-intro"><div><h2>Safety reports</h2><p>Review reports submitted by members and record their resolution.</p></div><span className="admin-total">{reports?.total ?? "—"} reports</span></div>
        <div className="admin-toolbar"><div className="admin-toolbar-spacer" /><select value={reportFilter} onChange={e => { setReportFilter(e.target.value); setOffset(0); }}><option value="">All statuses</option><option value="open">Open</option><option value="reviewing">Reviewing</option><option value="resolved">Resolved</option><option value="dismissed">Dismissed</option></select><button className="admin-action-button" onClick={() => void load("reports", 0)}>Apply</button></div>
        <div className="admin-table-wrap"><table className="admin-table"><thead><tr><th>Report</th><th>Submitted by</th><th>Target</th><th>Status</th><th>Submitted</th><th>Update status</th></tr></thead><tbody>
          {reports?.items.map(report => <tr key={report.id}><td><strong>{report.reason}</strong><small>{report.details || "No additional details"}</small></td><td><strong>{report.reporter_name}</strong><small>{report.reporter_email}</small></td><td>{report.listing_id ? "Listing" : report.reported_user_id ? "User" : "Unspecified"}</td><td><StatusPill status={report.status} /></td><td>{dateLabel(report.created_at)}</td><td><select className="admin-inline-select" value={report.status} onChange={e => void runAction(() => adminApi.updateReport(report.id, e.target.value as "open" | "reviewing" | "resolved" | "dismissed"), "Report status updated.")}><option value="open">Open</option><option value="reviewing">Reviewing</option><option value="resolved">Resolved</option><option value="dismissed">Dismissed</option></select></td></tr>)}
          {!reports?.items.length && <EmptyRow columns={6} text="No reports have been submitted yet." />}
        </tbody></table></div>
      </section>}

      {section === "audit" && <section className="admin-content">
        <div className="admin-section-intro"><div><h2>Audit trail</h2><p>Administrative actions recorded by the backend.</p></div><span className="admin-total">{audit?.total ?? "—"} events</span></div>
        <div className="admin-table-wrap"><table className="admin-table"><thead><tr><th>Action</th><th>Administrator</th><th>Entity</th><th>Details</th><th>Time</th></tr></thead><tbody>
          {audit?.items.map(event => <tr key={event.id}><td><strong>{event.action}</strong></td><td>{event.actor_name}</td><td>{event.entity_type || "—"}</td><td><code>{event.entity_id || "—"}</code></td><td>{dateLabel(event.created_at)}</td></tr>)}
          {!audit?.items.length && <EmptyRow columns={5} text="No administrative actions recorded yet." />}
        </tbody></table></div>
      </section>}

      {section !== "overview" && <div className="admin-pagination"><span>Showing {total ? offset + 1 : 0}–{Math.min(offset + pageSize, total || 0)} of {total ?? 0}</span><div><button disabled={offset === 0 || loading} onClick={() => void load(section, Math.max(0, offset - pageSize))}><ChevronLeft size={16} /> Previous</button><button disabled={offset + pageSize >= (total ?? 0) || loading} onClick={() => void load(section, offset + pageSize)}>Next <ChevronRight size={16} /></button></div></div>}
      <footer className="admin-footer"><span>Campus Hustle administration</span><span>Secure operations · Audit enabled</span></footer>
    </main>
  </div>;
}

function StatCard({ icon, label, value, detail, warning = false }: { icon: ReactNode; label: string; value: number; detail: string; warning?: boolean }) {
  return <article className={warning ? "admin-stat-card warning" : "admin-stat-card"}><div className="admin-stat-top"><span>{label}</span><i>{icon}</i></div><strong>{value.toLocaleString("en-IN")}</strong><small>{detail}</small></article>;
}
function QuickLink({ icon, title, text, onClick }: { icon: ReactNode; title: string; text: string; onClick: () => void }) {
  return <button className="admin-quick-link" onClick={onClick}><i>{icon}</i><span><strong>{title}</strong><small>{text}</small></span><ChevronRight size={16} /></button>;
}
function StatusPill({ status }: { status: string }) {
  const normalized = status.toLowerCase();
  return <span className={\`admin-status \${normalized}\`}><i />{status.replaceAll("_", " ")}</span>;
}
function EmptyRow({ columns, text }: { columns: number; text: string }) {
  return <tr><td colSpan={columns} className="admin-empty-row">{text}</td></tr>;
}

export default AdminDashboard;