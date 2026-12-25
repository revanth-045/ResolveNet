window.loadAgentModule = path => import(new URL(path, location.origin).href)
