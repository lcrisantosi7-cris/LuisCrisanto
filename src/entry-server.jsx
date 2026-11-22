/* eslint-disable react-refresh/only-export-components */
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter, Route, Routes } from 'react-router'
import RootLayout from './layouts/RootLayout'
import Home from './pages/Home'
import About from './pages/About'
import Projects from './pages/Projects'
import ProjectDetail from './pages/ProjectDetail'
import Contact from './pages/Contact'
import Cv from './pages/Cv'
import NotFound from './pages/NotFound'
import './i18n'

function ServerRoutes() {
  return (
    <Routes>
      <Route element={<RootLayout />}>
        <Route index element={<Home />} />
        <Route path="about" element={<About />} />
        <Route path="projects" element={<Projects />} />
        <Route path="projects/:slug" element={<ProjectDetail />} />
        <Route path="contact" element={<Contact />} />
        <Route path="cv" element={<Cv />} />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  )
}

export function render(url) {
  return renderToStaticMarkup(
    <MemoryRouter initialEntries={[url]}>
      <ServerRoutes />
    </MemoryRouter>,
  )
}
