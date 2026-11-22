import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useLocation } from 'react-router'
import { useTranslation } from 'react-i18next'
import { TransitionLink, TransitionNavLink } from './TransitionLink'
import LanguageToggle from './LanguageToggle'
import CvButton from './CvButton'
import { getLenis } from '../lib/lenisStore'
import { links } from '../data/links'

const NAV = [
    { to: '/', key: 'home', end: true },
    { to: '/about', key: 'about' },
    { to: '/projects', key: 'projects' },
]

// Debe coincidir con el breakpoint `md` de Tailwind (donde aparece la navegación de escritorio)
const DESKTOP_QUERY = '(min-width: 768px)'

const isItemActive = (item, pathname) =>
    item.end ? pathname === item.to : pathname.startsWith(item.to)

export default function Header() {
    const { t, i18n } = useTranslation()
    const { pathname } = useLocation()
    const [scrolled, setScrolled] = useState(false)
    const [hidden, setHidden] = useState(false)
    const [open, setOpen] = useState(false)
    const [indicator, setIndicator] = useState({ x: 0, w: 0, ready: false })

    const listRef = useRef(null)
    const toggleRef = useRef(null)
    const menuRef = useRef(null)
    const openRef = useRef(false)

    const activeIndex = NAV.findIndex((item) => isItemActive(item, pathname))

    // Mostrar/ocultar según la dirección del scroll
    useEffect(() => {
        let last = window.scrollY
        let ticking = false

        const onScroll = () => {
            if (ticking) return
            ticking = true
            requestAnimationFrame(() => {
                const y = window.scrollY
                setScrolled(y > 24)
                if (Math.abs(y - last) > 6) {
                    setHidden(y > 160 && y > last && !openRef.current)
                    last = y
                }
                ticking = false
            })
        }

        window.addEventListener('scroll', onScroll, { passive: true })
        return () => window.removeEventListener('scroll', onScroll)
    }, [])

    // Al cambiar de página: cerrar menú y volver a mostrar el header
    const [lastPath, setLastPath] = useState(pathname)
    if (lastPath !== pathname) {
        setLastPath(pathname)
        setOpen(false)
        setHidden(false)
    }

    // Si la pantalla pasa a tamaño escritorio (rotar el móvil, tablet, redimensionar),
    // cerrar el menú para no dejar el scroll bloqueado
    useEffect(() => {
        const mq = window.matchMedia(DESKTOP_QUERY)
        const onChange = (e) => {
            if (e.matches) setOpen(false)
        }
        mq.addEventListener('change', onChange)
        return () => mq.removeEventListener('change', onChange)
    }, [])

    // Menú móvil: bloquear scroll, página inerte, foco, Escape y trampa de foco
    useEffect(() => {
        openRef.current = open
        if (!open) return

        const lenis = getLenis()
        lenis?.stop()
        const previousOverflow = document.documentElement.style.overflow
        document.documentElement.style.overflow = 'hidden'

        // El resto de la página no recibe foco ni lectura de pantalla mientras el menú está abierto
        const inertTargets = ['#main', 'footer']
            .map((selector) => document.querySelector(selector))
            .filter(Boolean)
        inertTargets.forEach((el) => el.setAttribute('inert', ''))

        const focusables = () => [
            toggleRef.current,
            ...menuRef.current.querySelectorAll('a[href], button:not([disabled])'),
        ]
        focusables()[1]?.focus()

        const onKey = (e) => {
            if (e.key === 'Escape') {
                setOpen(false)
                toggleRef.current?.focus()
                return
            }
            if (e.key !== 'Tab') return
            const items = focusables()
            const first = items[0]
            const last = items[items.length - 1]
            if (e.shiftKey && document.activeElement === first) {
                e.preventDefault()
                last.focus()
            } else if (!e.shiftKey && document.activeElement === last) {
                e.preventDefault()
                first.focus()
            }
        }

        document.addEventListener('keydown', onKey)
        return () => {
            document.removeEventListener('keydown', onKey)
            document.documentElement.style.overflow = previousOverflow
            inertTargets.forEach((el) => el.removeAttribute('inert'))
            lenis?.start()
        }
    }, [open])

    // Indicador deslizante del enlace activo
    const measure = useCallback(() => {
        const el = listRef.current?.querySelectorAll('[data-nav-item]')[activeIndex]
        setIndicator(
            el ? { x: el.offsetLeft, w: el.offsetWidth, ready: true } : (s) => ({ ...s, ready: false }),
        )
    }, [activeIndex])

    useLayoutEffect(() => {
        measure()
        const observer = new ResizeObserver(measure)
        if (listRef.current) observer.observe(listRef.current)
        document.fonts?.ready.then(measure)
        return () => observer.disconnect()
    }, [measure, i18n.resolvedLanguage])

    const ease = 'ease-[cubic-bezier(.22,1,.36,1)]'

    return (
        <>
            <header
                className={`fixed inset-x-0 top-0 z-50 px-3 pt-3 transition-transform duration-500 ${ease} sm:px-5 sm:pt-4 ${hidden ? '-translate-y-[130%] focus-within:translate-y-0' : 'translate-y-0'
                    }`}
            >
                {/* 3 columnas: [menú | logo centrado | acciones] */}
                <div
                    className={`mx-auto grid max-w-6xl grid-cols-[1fr_auto_1fr] items-center gap-2 rounded-full p-2 ring-1 backdrop-blur-xl transition-[background-color,box-shadow] duration-500 ${scrolled || open
                            ? 'bg-navy-950/85 shadow-[0_10px_40px_-12px_rgba(0,0,0,0.7)] ring-white/15'
                            : 'bg-navy-950/40 ring-white/10'
                        }`}
                >
                    {/* Izquierda: navegación (escritorio) o hamburguesa (móvil) */}
                    <div className="flex items-center justify-start">
                        <nav aria-label={t('nav.label')} className="hidden md:block">
                            <ul ref={listRef} className="relative flex items-center">
                                <span
                                    aria-hidden="true"
                                    className={`absolute inset-y-0 left-0 rounded-full bg-white/10 ring-1 ring-white/10 transition-[transform,width,opacity] duration-500 ${ease}`}
                                    style={{
                                        transform: `translateX(${indicator.x}px)`,
                                        width: indicator.w,
                                        opacity: indicator.ready ? 1 : 0,
                                    }}
                                />
                                {NAV.map(({ to, key, end }) => (
                                    <li key={key} data-nav-item>
                                        <TransitionNavLink
                                            to={to}
                                            end={end}
                                            className={({ isActive }) =>
                                                `relative z-10 block rounded-full px-3 py-2 text-sm transition-colors lg:px-4 ${isActive ? 'text-cream-100' : 'text-cream-100/65 hover:text-cream-100'
                                                }`
                                            }
                                        >
                                            {t(`nav.${key}`)}
                                        </TransitionNavLink>
                                    </li>
                                ))}
                            </ul>
                        </nav>

                        <button
                            ref={toggleRef}
                            type="button"
                            aria-expanded={open}
                            aria-controls="mobile-menu"
                            aria-label={open ? t('nav.closeMenu') : t('nav.openMenu')}
                            onClick={() => setOpen((v) => !v)}
                            className="grid size-11 place-items-center rounded-full ring-1 ring-white/15 md:hidden"
                        >
                            <span className="relative block h-3 w-5">
                                <span
                                    className={`absolute left-0 top-0 h-0.5 w-5 rounded bg-cream-100 transition-transform duration-300 ${open ? 'translate-y-[5px] rotate-45' : ''
                                        }`}
                                />
                                <span
                                    className={`absolute bottom-0 left-0 h-0.5 w-5 rounded bg-cream-100 transition-transform duration-300 ${open ? '-translate-y-[5px] -rotate-45' : ''
                                        }`}
                                />
                            </span>
                        </button>
                    </div>

                    {/* Centro: logo */}
                    <TransitionLink
                        to="/"
                        aria-label={t('nav.homeAria')}
                        className="flex items-center justify-center gap-2.5 justify-self-center"
                    >
                        <img src="/assets/logos/logo.svg" alt="" width="32" height="32" className="size-8 -translate-y-0.5" />
                        <span className="hidden font-display text-lg font-bold tracking-tight min-[400px]:inline">
                            LC<span className="text-flame-500">.dev</span>
                        </span>
                    </TransitionLink>

                    {/* Derecha: idioma, CV y contacto */}
                    <div className="flex items-center justify-end gap-2">
                        <div className="hidden md:block">
                            <LanguageToggle />
                        </div>

                        <CvButton short className="hidden md:inline-flex" />

                        <TransitionNavLink
                            to="/contact"
                            className={({ isActive }) =>
                                `inline-flex min-h-10 items-center rounded-full px-3 text-xs font-medium text-navy-950 transition-[background-color,transform,box-shadow] duration-300 sm:px-4 sm:text-sm ${isActive
                                    ? 'bg-flame-400'
                                    : 'bg-flame-500 hover:-translate-y-px hover:bg-flame-400 hover:shadow-[0_8px_24px_-8px_rgba(255,106,19,0.8)]'
                                }`
                            }
                        >
                            {t('nav.contactCta')}
                        </TransitionNavLink>
                    </div>
                </div>
            </header>

            {/* Menú móvil: pantalla completa, con scroll si la pantalla es baja (celular horizontal) */}
            <div
                id="mobile-menu"
                ref={menuRef}
                role="dialog"
                aria-modal="true"
                aria-label={t('nav.label')}
                className={`fixed inset-x-0 top-0 z-40 flex h-dvh flex-col justify-between gap-10 overflow-y-auto overscroll-contain bg-navy-950/98 px-6 pb-8 pt-28 backdrop-blur-2xl transition-[opacity,visibility] duration-500 md:hidden ${open ? 'visible opacity-100' : 'invisible opacity-0'
                    }`}
            >
                <nav aria-label={t('nav.label')}>
                    <ul className="space-y-2">
                        {NAV.map(({ to, key, end }, i) => (
                            <li key={key} className="overflow-hidden">
                                <TransitionNavLink
                                    to={to}
                                    end={end}
                                    onClick={() => setOpen(false)}
                                    className={({ isActive }) =>
                                        `block font-display text-[length:clamp(2.75rem,13vw,4.5rem)] font-extrabold leading-[0.95] tracking-[-0.02em] transition-[transform,opacity] duration-700 ${ease} ${open ? 'translate-y-0 opacity-100' : 'translate-y-full opacity-0'
                                        } ${isActive ? 'text-flame-500' : 'text-cream-100'}`
                                    }
                                    style={{ transitionDelay: open ? `${120 + i * 70}ms` : '0ms' }}
                                >
                                    <span aria-hidden="true" className="mr-3 align-top font-mono text-sm font-normal tracking-normal text-cream-100/30">
                                        0{i + 1}
                                    </span>
                                    {t(`nav.${key}`)}
                                </TransitionNavLink>
                            </li>
                        ))}
                    </ul>
                </nav>

                <div className="space-y-5">
                    <CvButton className="w-full py-3" onClick={() => setOpen(false)} />

                    <ul className="flex flex-wrap items-center gap-x-6 font-mono text-xs text-cream-100/60">
                        <li>
                            <a href={links.github} target="_blank" rel="noopener noreferrer" className="inline-block py-3 hover:text-cream-100">
                                GitHub
                            </a>
                        </li>
                        <li>
                            <a href={links.linkedin} target="_blank" rel="noopener noreferrer" className="inline-block py-3 hover:text-cream-100">
                                LinkedIn
                            </a>
                        </li>
                        <li>
                            <a href={`mailto:${links.email}`} className="inline-block py-3 hover:text-cream-100">
                                Email
                            </a>
                        </li>
                    </ul>

                    <div className="flex items-center justify-between">
                        <LanguageToggle />
                        <span className="font-mono text-xs text-cream-100/50">© 2026 LC.dev</span>
                    </div>
                </div>
            </div>
        </>
    )
}