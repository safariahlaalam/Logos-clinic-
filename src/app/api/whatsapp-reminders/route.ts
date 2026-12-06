// دالة مساعدة للتحقق من الجلسة ودور السوبر أدمن
function getAuthContext(session: { role?: string; authenticated?: boolean } | null | undefined) {
  const role = session?.role || '';
  const isAuthenticated =
    Boolean(session) &&
    session?.authenticated !== false &&
    role !== '' &&
    role !== 'guest' &&
    role !== 'anonymous';
  const isSuperAdmin = role === 'super_admin';

  return { isAuthenticated, isSuperAdmin, role };
}

export async function GET() {
  const session = await getServerLanSession();
  const { isAuthenticated, isSuperAdmin } = getAuthContext(session);

  if (!isAuthenticated) {
    return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
  }

  const lanSnap = lanSyncStore.getSnapshot();
  const canConfigure =
    isSuperAdmin ||
    hasClinicPermission(session.role, 'manage_users_permissions', lanSnap.accessPolicy);
  const canManageAppointments =
    isSuperAdmin ||
    hasClinicPermission(session.role, 'manage_appointments', lanSnap.accessPolicy);

  if (!canManageAppointments && !canConfigure) {
    return NextResponse.json({ ok: false, error: 'Forbidden' }, { status: 403 });
  }

  const snapshot = whatsappReminderStore.getSnapshot();

  return NextResponse.json({
    ok: true,
    role: session.role,
    isSuperAdmin,
    canConfigure,
    ...snapshot,
  });
}

export async function POST(req: NextRequest) {
  try {
    const session = await getServerLanSession();
    const { isAuthenticated, isSuperAdmin } = getAuthContext(session);

    if (!isAuthenticated) {
      return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
    }

    const body = await req.json();
    const action = String(body?.action || '');
    const lanSnap = lanSyncStore.getSnapshot();

    const canManageAppointments =
      isSuperAdmin ||
      hasClinicPermission(session.role, 'manage_appointments', lanSnap.accessPolicy);
    const canConfigure =
      isSuperAdmin ||
      hasClinicPermission(session.role, 'manage_users_permissions', lanSnap.accessPolicy);

    if (!canManageAppointments && !canConfigure) {
      return NextResponse.json(
        { ok: false, error: 'Forbidden: insufficient clinic permissions.' },
        { status: 403 }
      );
    }

    // داخل الإجراءات الحالية، أضف هذا الشرط داخل action === 'test_connection':
    if (action === 'test_connection') {
      if (!canConfigure) {
        return NextResponse.json({ ok: false, error: 'Forbidden' }, { status: 403 });
      }
      const test = await whatsappReminderStore.testCloudApiConnection();
      return NextResponse.json({
        ok: test.ok,
        ...test,
        diagnostics: whatsappReminderStore.getDiagnostics(),
      });
    }

    // ... بقية الإجراءات (update_config, upsert_rule, ...) تعمل الآن تلقائياً للسوبر أدمن
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : 'Server error' },
      { status: 500 }
    );
  }
}
