import { createFileRoute, redirect } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { Bell, ShieldX } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { SiteHeader, SiteFooter } from "@/components/SiteHeader";
import { AdminPhaseOne } from "@/components/AdminPhaseOne";
import { AdminIdentityReviewDialog, type AdminReviewPerson } from "@/components/AdminIdentityReviewDialog";

export const Route = createFileRoute("/_authenticated/admin")({
  beforeLoad: async () => {
    const { data } = await supabase.auth.getUser();
    if (!data.user) throw redirect({ to: "/auth", search: { mode: "signin" } });
    const { data: role, error } = await supabase.rpc("has_role", { _user_id: data.user.id, _role: "admin" });
    if (error || !role) throw redirect({ to: "/" });
  },
  head: () => ({ meta: [
    { title: "Admin — RentReady" },
    { name: "description", content: "Review identity verifications and property listings." },
    { property: "og:title", content: "Admin — RentReady" },
    { property: "og:description", content: "Review identity verifications and property listings." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: AdminPage,
});

type PendingUser = AdminReviewPerson;
type Notification = { id: string; kind: string; message: string; created_at: string };

function AdminPage() {
  const { user } = Route.useRouteContext();
  const [isAdmin, setIsAdmin] = useState<boolean | null>(null);
  const [pending, setPending] = useState<PendingUser[]>([]);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [selectedVerification, setSelectedVerification] = useState<PendingUser | null>(null);

  const load = useCallback(async () => {
    const { data: role, error: roleError } = await supabase.rpc("has_role", { _user_id: user.id, _role: "admin" });
    if (roleError) {
      setIsAdmin(false);
      toast.error("Could not confirm administrator access");
      return;
    }
    setIsAdmin(!!role);
    if (!role) return;

    const [{ data: profiles, error: profilesError }, { data: activity, error: activityError }] = await Promise.all([
      supabase.from("profiles")
        .select("id, full_name, phone, account_type, id_type, id_number, id_document_path, verification_status, created_at")
        .eq("verification_status", "pending")
        .order("created_at", { ascending: false }),
      supabase.from("admin_notifications")
        .select("id, kind, message, created_at")
        .order("created_at", { ascending: false })
        .limit(50),
    ]);

    if (profilesError) toast.error("Could not load identity reviews");
    if (activityError) toast.error("Could not load admin activity");
    setPending((profiles ?? []).map((profile) => ({
      ...profile,
      email: "Email unavailable",
      selfie_document_path: null,
    })));
    setNotifications(activity ?? []);
  }, [user.id]);

  useEffect(() => { void load(); }, [load]);

  async function decide(approved: boolean) {
    const applicant = selectedVerification;
    if (!applicant?.id_document_path) {
      toast.error("An ID document must be uploaded before review");
      return;
    }
    setBusyId(applicant.id);
    const { error } = await supabase.from("profiles").update({
      verification_status: approved ? "approved" : "rejected",
      verified_at: approved ? new Date().toISOString() : null,
    }).eq("id", applicant.id);
    setBusyId(null);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success(approved ? "Identity approved — this landlord can post" : "Identity submission rejected");
    setPending((profiles) => profiles.filter((profile) => profile.id !== applicant.id));
    setSelectedVerification(null);
  }

  if (isAdmin === false) {
    return (
      <div className="min-h-screen bg-muted/40">
        <SiteHeader />
        <div className="mx-auto max-w-xl px-5 py-20 text-center">
          <ShieldX className="mx-auto h-12 w-12 text-muted-foreground" />
          <h1 className="mt-4 text-2xl font-bold">Admins only</h1>
          <p className="mt-2 text-muted-foreground">This area is restricted to the RentReady review team.</p>
        </div>
        <SiteFooter />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-muted/40">
      <SiteHeader />
      <main className="mx-auto max-w-5xl px-5 py-10">
        <h1 className="text-3xl font-bold">Admin Dashboard</h1>
        <p className="mt-1 text-muted-foreground">Review identity documents, property listings, and reports.</p>

        <section className="mt-8">
          <h2 className="text-xl font-bold">Identity verification review ({pending.length})</h2>
          <p className="mt-1 text-sm text-muted-foreground">Review each submitted ID before a landlord can publish listings.</p>
          {pending.length === 0 ? (
            <p className="mt-3 rounded-xl bg-card p-6 text-sm text-muted-foreground">No identity reviews are waiting.</p>
          ) : (
            <div className="mt-3 space-y-3">
              {pending.map((profile) => (
                <button key={profile.id} type="button" onClick={() => setSelectedVerification(profile)} className="flex w-full flex-wrap items-center justify-between gap-4 rounded-xl bg-card p-5 text-left shadow-card transition hover:ring-2 hover:ring-primary/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
                  <span>
                    <span className="block font-semibold">{profile.full_name || "Unnamed user"}</span>
                    <span className="mt-1 block text-sm text-muted-foreground">{profile.email} · {profile.phone || "No phone"} · {profile.account_type}</span>
                    <span className="mt-1 block text-xs text-muted-foreground">Joined {new Date(profile.created_at).toLocaleDateString("en-NG")}{profile.id_type ? ` · ${profile.id_type}` : ""}</span>
                  </span>
                  <span className="rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">{profile.id_document_path ? "ID uploaded" : "Awaiting ID"}</span>
                </button>
              ))}
            </div>
          )}
          <AdminIdentityReviewDialog
            open={!!selectedVerification}
            onOpenChange={(open) => { if (!open) setSelectedVerification(null); }}
            person={selectedVerification}
            mode="identity"
            busy={selectedVerification ? busyId === selectedVerification.id : false}
            onApprove={() => void decide(true)}
            onReject={() => void decide(false)}
          />
        </section>

        <section className="mt-10">
          <h2 className="text-xl font-bold">Listings, promotions, and reports</h2>
          <AdminPhaseOne />
        </section>

        <section className="mt-10" aria-label="Admin activity">
          <h2 className="flex items-center gap-2 text-xl font-bold"><Bell className="h-5 w-5" /> Activity</h2>
          <div className="mt-3 divide-y divide-border rounded-xl bg-card shadow-card">
            {notifications.length === 0 && <p className="p-6 text-sm text-muted-foreground">No activity yet.</p>}
            {notifications.map((notification) => (
              <div key={notification.id} className="flex flex-wrap items-center justify-between gap-4 px-5 py-3 text-sm">
                <span><span className="mr-2 rounded bg-muted px-2 py-0.5 text-xs font-medium uppercase">{notification.kind}</span>{notification.message}</span>
                <span className="shrink-0 text-xs text-muted-foreground">{new Date(notification.created_at).toLocaleString("en-NG")}</span>
              </div>
            ))}
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}