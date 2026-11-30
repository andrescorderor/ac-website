import webpush from 'web-push';
import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = process.env.SUPABASE_URL || 'https://epsrgbfnidejfuysjnli.supabase.co';
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY || 'sb_publishable_DvB_j8sZX3Vtkw4QFPlWSg_hSF1qnIK';

const VAPID_PUBLIC_KEY = process.env.VAPID_PUBLIC_KEY || 'BFMrFY-j-MXeAU3olGKxMpp6kZjQLnSLh3BjZKQuoPYnMGjSKbQvy8nJKuZsoSYss7cvkBf-59jeg1CxHJlKwd4';
const VAPID_PRIVATE_KEY = process.env.VAPID_PRIVATE_KEY;
const VAPID_SUBJECT = 'mailto:andresmcorderor@admin.com';

if (!VAPID_PRIVATE_KEY) {
  console.warn('⚠️ VAPID_PRIVATE_KEY no está definida en las variables de entorno (GitHub Secrets). Omitiendo despacho Web Push.');
  process.exit(0);
}

webpush.setVapidDetails(VAPID_SUBJECT, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY);

// Desactivar realtime para prevenir fallos por falta de WebSocket en runners de Node
const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
  auth: {
    persistSession: false,
    autoRefreshToken: false,
  },
  realtime: false,
});

async function checkAndSendPushNotifications() {
  console.log('🚀 Iniciando escaneo diario para Notificaciones Web Push...');

  let subscriptions = [];
  let notificationsToSend = [];

  // Método 1: Intentar mediante función RPC de Supabase (SECURITY DEFINER)
  // Esto permite extraer datos del día sin requerir permisos RLS maestros ni exponer datos privados.
  try {
    const { data: rpcResult, error: rpcError } = await supabase.rpc('get_daily_notifications_to_send');
    if (!rpcError && rpcResult) {
      subscriptions = rpcResult.subscriptions || [];
      notificationsToSend = rpcResult.notifications || [];
      console.log(`⚡ Modo RPC ejecutado con éxito: ${subscriptions.length} dispositivos suscritos, ${notificationsToSend.length} alertas para hoy.`);
    } else {
      if (rpcError) {
        console.warn('⚠️ La función RPC get_daily_notifications_to_send no está disponible o falló:', rpcError.message);
        console.log('ℹ️ Recurriendo al escaneo directo de tablas...');
      }
    }
  } catch (err) {
    console.warn('⚠️ Error al invocar RPC:', err.message);
  }

  // Método 2: Fallback directo a tablas si la RPC no devolvió resultados o no existe
  if (subscriptions.length === 0 && notificationsToSend.length === 0) {
    const { data: subs, error: subErr } = await supabase.from('push_subscriptions').select('*');
    if (subErr) {
      console.error('❌ Error al obtener suscripciones de push_subscriptions:', subErr.message);
      return;
    }
    subscriptions = subs || [];

    if (subscriptions.length === 0) {
      console.log('ℹ️ No hay suscripciones de dispositivos registradas en push_subscriptions.');
      return;
    }

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const todayIso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
    const tomorrow = new Date(today);
    tomorrow.setDate(today.getDate() + 1);
    const DAY_MS = 1000 * 60 * 60 * 24;

    function parseLocalDate(str) {
      if (!str || typeof str !== 'string') return null;
      const parts = str.split('T')[0].split('-');
      if (parts.length < 3) return null;
      const dt = new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10));
      dt.setHours(0, 0, 0, 0);
      return Number.isNaN(dt.getTime()) ? null : dt;
    }

    function getWeekMonday(d) {
      const copy = new Date(d.getFullYear(), d.getMonth(), d.getDate());
      const day = copy.getDay();
      copy.setDate(copy.getDate() + (day === 0 ? -6 : 1 - day));
      copy.setHours(0, 0, 0, 0);
      return copy;
    }

    function parseRemMeta(r) {
      const rawNotes = r.notes || '';
      const anchor = parseLocalDate(r.date || r.event_date) || today;
      const m = rawNotes.match(/^\[\[rem:v1\|([^\]]+)\]\]\n?/);
      if (!m) {
        return { freq: r.recurring ? 'yearly' : 'none', interval: 1, weekdays: [anchor.getDay()], category: r.category || 'General', completed: false, lastDoneDate: null };
      }
      const map = {};
      for (const pair of m[1].split('|')) {
        const idx = pair.indexOf('=');
        if (idx > 0) map[pair.slice(0, idx)] = pair.slice(idx + 1);
      }
      const days = map.days ? map.days.split(',').map((n) => parseInt(n, 10)).filter((n) => !Number.isNaN(n)) : [anchor.getDay()];
      return {
        freq: map.freq || (r.recurring ? 'yearly' : 'none'),
        interval: Math.max(1, parseInt(map.interval || '1', 10) || 1),
        weekdays: days.length ? days : [anchor.getDay()],
        category: map.cat || r.category || 'General',
        completed: map.done === '1',
        lastDoneDate: map.lastDone || null,
      };
    }

    function matchesDate(anchor, meta, candidate) {
      const daysInCandMonth = new Date(candidate.getFullYear(), candidate.getMonth() + 1, 0).getDate();
      if (meta.freq === 'none') return candidate.getTime() === anchor.getTime();
      if (meta.freq === 'yearly') {
        const clamped = Math.min(anchor.getDate(), new Date(candidate.getFullYear(), anchor.getMonth() + 1, 0).getDate());
        if (candidate.getMonth() !== anchor.getMonth() || candidate.getDate() !== clamped) return false;
        return meta.interval <= 1 || ((candidate.getFullYear() - anchor.getFullYear()) >= 0 && (candidate.getFullYear() - anchor.getFullYear()) % meta.interval === 0);
      }
      if (candidate.getTime() < anchor.getTime()) return false;
      if (meta.freq === 'daily') return Math.round((candidate.getTime() - anchor.getTime()) / DAY_MS) % meta.interval === 0;
      if (meta.freq === 'weekly') {
        const set = new Set(meta.weekdays);
        if (!set.has(candidate.getDay())) return false;
        if (meta.interval <= 1) return true;
        const first = new Date(anchor);
        for (let i = 0; i < 7; i++) { if (set.has(first.getDay())) break; first.setDate(first.getDate() + 1); }
        const weeksDiff = Math.round((getWeekMonday(candidate).getTime() - getWeekMonday(first).getTime()) / (7 * DAY_MS));
        return weeksDiff >= 0 && weeksDiff % meta.interval === 0;
      }
      if (meta.freq === 'quincenal') return candidate.getDate() === 1 || candidate.getDate() === 15;
      if (meta.freq === 'monthly') {
        const mDiff = (candidate.getFullYear() - anchor.getFullYear()) * 12 + (candidate.getMonth() - anchor.getMonth());
        return mDiff >= 0 && mDiff % meta.interval === 0 && candidate.getDate() === Math.min(anchor.getDate(), daysInCandMonth);
      }
      return false;
    }

    // Escaneo de recordatorios (soporta recurrencia diaria, semanal por días, quincenal, mensual y anual)
    const { data: reminders } = await supabase.from('reminders').select('*');
    if (reminders && reminders.length > 0) {
      for (const r of reminders) {
        const anchor = parseLocalDate(r.date || r.event_date);
        if (!anchor) continue;
        const meta = parseRemMeta(r);
        if (meta.freq === 'none' && meta.completed) continue;

        if (matchesDate(anchor, meta, today) && meta.lastDoneDate !== todayIso) {
          notificationsToSend.push({
            title: `🔔 ${r.title}`,
            body: `¡HOY toca este recordatorio! (${meta.category})${r.time ? ` a las ${r.time} hrs` : ''}.`,
            url: '/admin/panel/recordatorios',
          });
        } else if (
          (meta.freq === 'none' || meta.freq === 'monthly' || meta.freq === 'yearly') &&
          matchesDate(anchor, meta, tomorrow)
        ) {
          notificationsToSend.push({
            title: `🔔 Recordatorio Mañana: ${r.title}`,
            body: `Mañana tienes programado: ${r.title} (${meta.category}).`,
            url: '/admin/panel/recordatorios',
          });
        }
      }
    }

    // Escaneo de tareas pendientes
    const { data: tasks } = await supabase.from('tasks').select('*').eq('completed', false);
    if (tasks && tasks.length > 0) {
      for (const t of tasks) {
        if (!t.due_date) continue;
        const target = new Date(t.due_date + 'T00:00:00');
        const diffDays = Math.ceil((target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));

        if (diffDays === 0) {
          notificationsToSend.push({
            title: `✅ Tarea Pendiente: ${t.title}`,
            body: '¡Esta tarea vence el día de HOY!',
            url: '/admin/panel/pendientes',
          });
        }
      }
    }

    // Escaneo de plantas
    const { data: plants } = await supabase.from('plants').select('*');
    if (plants && plants.length > 0) {
      for (const p of plants) {
        if (!p.last_watered_at || !p.watering_frequency_days) continue;

        const parts = p.last_watered_at.split('-');
        const wateredDate = new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10));
        wateredDate.setHours(0, 0, 0, 0);

        const nextWatering = new Date(wateredDate);
        nextWatering.setDate(nextWatering.getDate() + p.watering_frequency_days);

        const diffDays = Math.ceil((nextWatering.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));

        if (diffDays <= 0) {
          notificationsToSend.push({
            title: `${p.emoji || '🪴'} Riego Hoy: ${p.nickname}`,
            body: `¡Hoy toca regar a ${p.nickname} (${p.species})!`,
            url: '/admin/panel/plantas',
          });
        }
      }
    }
  }

  if (subscriptions.length === 0) {
    console.log('ℹ️ No hay suscripciones de dispositivos a las cuales enviar notificaciones.');
    return;
  }

  console.log(`🔔 Notificaciones a despachar hoy: ${notificationsToSend.length} a ${subscriptions.length} dispositivo(s)`);

  if (notificationsToSend.length === 0) {
    console.log('✨ Todo al día. No hay alertas pendientes para despachar hoy.');
    return;
  }

  // Enviar notificaciones cifradas a través de Web Push Protocol
  let sentCount = 0;
  let failCount = 0;

  for (const sub of subscriptions) {
    if (!sub.endpoint || !sub.p256dh || !sub.auth) {
      console.warn(`⚠️ Suscripción incompleta ignorada: id=${sub.id || 'desconocido'}`);
      continue;
    }

    const pushSubscription = {
      endpoint: sub.endpoint,
      keys: {
        p256dh: sub.p256dh,
        auth: sub.auth,
      },
    };

    for (const notif of notificationsToSend) {
      const payload = JSON.stringify({
        title: notif.title,
        body: notif.body,
        icon: '/assets/ac-website-icon-192.png',
        badge: '/assets/ac-website-icon-192.png',
        data: { url: notif.url || '/admin/panel/dashboard' },
        tag: notif.tag || `push-${Date.now()}`,
      });

      try {
        await webpush.sendNotification(pushSubscription, payload);
        sentCount++;
        console.log(`✅ Push enviado con éxito -> ${notif.title}`);
      } catch (err) {
        failCount++;
        console.error(`❌ Error enviando push a ${sub.endpoint.substring(0, 35)}...:`, err.statusCode || err.message);
        if (err.statusCode === 404 || err.statusCode === 410) {
          // Suscripción caducada o app desinstalada: limpiar
          if (sub.id) {
            await supabase.from('push_subscriptions').delete().eq('id', sub.id);
            console.log(`🗑️ Suscripción caducada eliminada (${sub.id})`);
          }
        }
      }
    }
  }

  console.log(`🎉 Proceso de notificación push completado. Enviadas con éxito: ${sentCount}, Fallidas: ${failCount}`);
}

checkAndSendPushNotifications();
