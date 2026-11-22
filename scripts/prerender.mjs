import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const root = resolve(process.cwd())
const dist = resolve(root, 'dist')
const serverEntry = resolve(root, 'dist-server/entry-server.js')
const { render } = await import(pathToFileURL(serverEntry).href)
const shell = await readFile(resolve(dist, 'index.html'), 'utf8')

const pages = [
  {
    path: '/',
    title: 'Luis Angel Crisanto Silupú | Ingeniería de Sistemas y Full Stack',
    description: 'Portafolio de Luis Angel Crisanto Silupú, estudiante de Ingeniería de Sistemas en la UCV y desarrollador Full Stack en Perú.',
  },
  {
    path: '/about',
    title: 'Sobre mí | Luis Crisanto',
    description: 'Conoce la formación, habilidades y enfoque profesional de Luis Angel Crisanto Silupú, desarrollador Full Stack en Perú.',
  },
  {
    path: '/projects',
    title: 'Proyectos | Luis Crisanto',
    description: 'Casos de estudio y proyectos de software de Luis Crisanto: analítica, sistemas veterinarios, educación y visión por computadora.',
  },
  {
    path: '/projects/retailvision',
    title: 'RetailVision Analytics | Luis Crisanto',
    description: 'Caso de estudio de RetailVision Analytics: detección, seguimiento y analítica de personas por zonas con visión por computadora.',
  },
  {
    path: '/projects/alfapet',
    title: 'AlfaPet | Luis Crisanto',
    description: 'Caso de estudio de AlfaPet, sistema de gestión clínica veterinaria con pacientes, citas, inventario, ventas y permisos por rol.',
  },
  {
    path: '/projects/educore',
    title: 'EduCore | Luis Crisanto',
    description: 'Caso de estudio de EduCore, plataforma de gestión académica para colegios con matrículas, asistencia, calificaciones y boletas.',
  },
  {
    path: '/contact',
    title: 'Contacto | Luis Crisanto',
    description: 'Contacta a Luis Crisanto para conversar sobre oportunidades laborales, APIs, desarrollo Full Stack y visión por computadora.',
  },
  {
    path: '/cv',
    title: 'CV | Luis Crisanto',
    description: 'Currículum de Luis Angel Crisanto Silupú, estudiante de Ingeniería de Sistemas y desarrollador Full Stack en Perú.',
  },
]

function escapeHtml(value) {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('"', '&quot;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
}

function replaceMeta(html, page) {
  const title = escapeHtml(page.title)
  const description = escapeHtml(page.description)
  const canonical = `https://luis-crisanto.vercel.app${page.path === '/' ? '/' : page.path}`
  let result = html.replace(/<title>[^<]*<\/title>/, `<title>${title}</title>`)
  result = result.replace(/(<meta name="description"\s+content=")[^"]*(")/, `$1${description}$2`)
  result = result.replace(/(<link rel="canonical" href=")[^"]*("\s*\/?>)/, `$1${canonical}$2`)
  result = result.replace(/(<meta property="og:url" content=")[^"]*(")/, `$1${canonical}$2`)
  result = result.replace(/(<meta property="og:title" content=")[^"]*(")/, `$1${title}$2`)
  result = result.replace(/(<meta property="og:description"\s+content=")[^"]*(")/, `$1${description}$2`)
  result = result.replace(/(<meta name="twitter:title" content=")[^"]*(")/, `$1${title}$2`)
  result = result.replace(/(<meta name="twitter:description"\s+content=")[^"]*(")/, `$1${description}$2`)
  return result
}

for (const page of pages) {
  const markup = render(page.path)
  const html = replaceMeta(shell.replace('<div id="root"></div>', `<div id="root">${markup}</div>`), page)
  const output = page.path === '/' ? resolve(dist, 'index.html') : resolve(dist, page.path.slice(1), 'index.html')
  await mkdir(dirname(output), { recursive: true })
  await writeFile(output, `${html}\n`)
  console.log(`prerendered ${page.path} -> ${output}`)
}
