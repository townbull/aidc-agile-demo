import { createRoot } from 'react-dom/client'
import { HashRouter, Navigate, Route, Routes } from 'react-router'
import './app.css'
import { StoreProvider } from './model/store'
import HomePage from './screens/HomePage'
import ProjectsPage from './screens/ProjectsPage'
import ProjectPage from './screens/ProjectPage'
import OntologyPage from './screens/OntologyPage'
import SchemaPage from './screens/SchemaPage'

function App() {
  return (
    <Routes>
      <Route path="/" element={<HomePage />} />
      <Route path="/projects" element={<ProjectsPage />} />
      <Route path="/p/:id" element={<ProjectPage />} />
      <Route path="/ontology" element={<OntologyPage />} />
      <Route path="/ontology/schema" element={<SchemaPage />} />
      {/* 旧地址 #/kg（产品知识图谱）转到产品认知本体 */}
      <Route path="/kg" element={<Navigate to="/ontology" replace />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}

// 用 HashRouter（地址形如 index.html#/projects），这样不起服务器、直接双击 HTML 文件也能切换页面。
createRoot(document.getElementById('root')!).render(
  <HashRouter>
    <StoreProvider>
      <App />
    </StoreProvider>
  </HashRouter>,
)
