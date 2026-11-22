/* global process */
// Función serverless de Vercel (Node.js). Los secretos viven SOLO en variables de entorno.
import { buildNotificationHtml, buildConfirmationHtml } from '../src/lib/emailTemplates.js'

const BREVO_URL = 'https://api.brevo.com/v3/smtp/email'
const TURNSTILE_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify'
const NOTIFY_TO = process.env.CONTACT_TO
const SENDER_EMAIL = process.env.CONTACT_SENDER // debe ser un remitente verificado en Brevo
const SENDER_NAME = 'LC.dev'
const IS_PROD = process.env.VERCEL_ENV === 'production'

const MAX_LEN = 2000
// Mantener sincronizado con TYPES de src/pages/Contact.jsx
const PROJECT_TYPES = ['Oportunidad laboral', 'Backend & APIs', 'Full Stack', 'Visión por computadora', 'Otro']

const DEFAULT_ORIGINS = [
    'https://luis-crisanto.vercel.app',
    ...(IS_PROD ? [] : ['http://localhost:5173', 'http://localhost:3000']),
]
// Dominios extra (opcional): variable ALLOWED_ORIGINS en Vercel, separados por coma
const ALLOWED_ORIGINS = [
    ...DEFAULT_ORIGINS,
    ...String(process.env.ALLOWED_ORIGINS ?? '')
        .split(',')
        .map((s) => s.trim().replace(/\/$/, ''))
        .filter(Boolean),
]

// ── Límite básico en memoria (por instancia, mejor esfuerzo) ─────────────────
const WINDOW_MS = 10 * 60 * 1000
const MAX_PER_IP = 3
const MAX_PER_EMAIL = 2
const hits = new Map()

const isLimited = (key, max) => {
    const now = Date.now()
    const recent = (hits.get(key) ?? []).filter((t) => now - t < WINDOW_MS)
    if (recent.length >= max) {
        hits.set(key, recent)
        return true
    }
    recent.push(now)
    hits.set(key, recent)
    return false
}

// ── Helpers ──────────────────────────────────────────────────────────────────
const clean = (v, max = MAX_LEN) =>
    String(v ?? '')
        .replace(/<[^>]*>/g, '')
        .replace(/[<>]/g, '')
        .trim()
        .slice(0, max)

const isValidEmail = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)

const getIp = (req) =>
    String(req.headers['x-vercel-forwarded-for'] ?? req.headers['x-real-ip'] ?? req.headers['x-forwarded-for'] ?? '')
        .split(',')[0]
        .trim() ||
    req.socket?.remoteAddress ||
    'unknown'

const fail = (res, status, code, error) => res.status(status).json({ ok: false, code, error })

// Mismo sitio (producción, vista previa o dominio propio) o lista explícita
function isAllowedOrigin(req) {
    const origin = req.headers.origin
    if (!origin) return true
    if (ALLOWED_ORIGINS.includes(origin)) return true
    try {
        const host = String(req.headers['x-forwarded-host'] ?? req.headers.host ?? '').split(',')[0].trim()
        return host !== '' && new URL(origin).host === host
    } catch {
        return false
    }
}

// Cloudflare Turnstile: solo se exige si TURNSTILE_SECRET está configurada
async function verifyTurnstile(token, ip) {
    if (!token) return false
    const ctrl = new AbortController()
    const timer = setTimeout(() => ctrl.abort(), 5_000)
    try {
        const params = new URLSearchParams({ secret: process.env.TURNSTILE_SECRET, response: token })
        if (ip && ip !== 'unknown') params.set('remoteip', ip)
        const res = await fetch(TURNSTILE_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: params,
            signal: ctrl.signal,
        })
        const data = await res.json()
        return data.success === true
    } catch {
        return false
    } finally {
        clearTimeout(timer)
    }
}

async function sendBrevo(apiKey, { to, subject, html, replyTo }) {
    const ctrl = new AbortController()
    const timer = setTimeout(() => ctrl.abort(), 10_000)
    try {
        const res = await fetch(BREVO_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', accept: 'application/json', 'api-key': apiKey },
            body: JSON.stringify({
                sender: { name: SENDER_NAME, email: SENDER_EMAIL },
                to: [{ email: to }],
                ...(replyTo ? { replyTo } : {}),
                subject,
                htmlContent: html,
            }),
            signal: ctrl.signal,
        })
        if (!res.ok) {
            const err = await res.json().catch(() => ({}))
            throw new Error(err.message || `Brevo error ${res.status}`)
        }
    } finally {
        clearTimeout(timer)
    }
}

// ── Handler ──────────────────────────────────────────────────────────────────
export default async function handler(req, res) {
    res.setHeader('Cache-Control', 'no-store')

    // Chequeo de salud (sin datos internos)
    if (req.method === 'GET') {
        return res.status(200).json({ ok: true })
    }

    if (req.method !== 'POST') {
        res.setHeader('Allow', 'GET, POST')
        return fail(res, 405, 'method', 'Método no permitido.')
    }

    if (!isAllowedOrigin(req)) {
        console.warn('[contact] Origen rechazado:', req.headers.origin, '| host:', req.headers.host)
        return fail(res, 403, 'origin', 'Origen no permitido.')
    }

    const apiKey = process.env.BREVO_API_KEY
    if (!apiKey || !NOTIFY_TO || !SENDER_EMAIL) {
        const missing = [
            !apiKey && 'BREVO_API_KEY',
            !NOTIFY_TO && 'CONTACT_TO',
            !SENDER_EMAIL && 'CONTACT_SENDER',
        ].filter(Boolean)
        console.error('[contact] Faltan variables de entorno:', missing.join(', '))
        return fail(res, 500, 'config', 'El servicio de correo no está configurado.')
    }

    let body = req.body
    if (typeof body === 'string') {
        try {
            body = JSON.parse(body)
        } catch {
            body = null
        }
    }
    if (!body || typeof body !== 'object') {
        return fail(res, 400, 'bad_request', 'Solicitud inválida.')
    }

    // Campo trampa: si un bot lo llena, respondemos "ok" sin enviar nada
    if (body.company) {
        console.warn('[contact] Campo trampa lleno; mensaje descartado')
        return res.status(200).json({ ok: true })
    }

    const name = clean(body.name, 100).replace(/\s+/g, ' ')
    const email = clean(body.email, 200)
    const type = PROJECT_TYPES.includes(body.type) ? body.type : ''
    const message = clean(body.message)

    if (!name) return fail(res, 400, 'name', 'Escribe tu nombre.')
    if (!isValidEmail(email)) return fail(res, 400, 'email', 'El correo no parece válido.')
    if (message.length < 10) return fail(res, 400, 'message', 'Cuéntame un poco más en el mensaje.')

    const ip = getIp(req)

    // Captcha (solo si está configurado)
    if (process.env.TURNSTILE_SECRET && !(await verifyTurnstile(String(body.token ?? ''), ip))) {
        return fail(res, 400, 'captcha', 'No se pudo verificar que eres humano.')
    }

    // Límites
    if (hits.size > 5000) hits.clear()
    if (isLimited(`ip:${ip}`, MAX_PER_IP) || isLimited(`em:${email.toLowerCase()}`, MAX_PER_EMAIL)) {
        res.setHeader('Retry-After', String(WINDOW_MS / 1000))
        return fail(res, 429, 'rate_limited', 'Demasiados mensajes seguidos. Intenta de nuevo en unos minutos.')
    }

    const fullMessage = type ? `Tipo de mensaje: ${type}\n\n${message}` : message

    // 1) Notificación para ti (si falla, se informa error)
    try {
        await sendBrevo(apiKey, {
            to: NOTIFY_TO,
            subject: `📬 Nuevo mensaje de ${name}`,
            html: buildNotificationHtml(name, email, fullMessage),
            replyTo: { email, name },
        })
    } catch (err) {
        console.error('[contact] Falló la notificación:', err.message)
        return fail(res, 502, 'send_failed', 'No se pudo enviar el mensaje. Intenta de nuevo en unos minutos.')
    }

    // 2) Confirmación para el visitante (asunto fijo: no incluye texto controlado por el visitante)
    let confirmationSent = true
    try {
        await sendBrevo(apiKey, {
            to: email,
            subject: 'Gracias por escribirme — LC.dev',
            html: buildConfirmationHtml(name),
        })
    } catch (err) {
        confirmationSent = false
        console.error('[contact] Falló la confirmación:', err.message)
    }

    return res.status(200).json({ ok: true, confirmationSent })
}