import { ToastProvider } from './components/index.js';
import { ComponentDemoPage } from './pages/ComponentDemoPage.jsx';

export function App() {
  return (
    <ToastProvider>
      <ComponentDemoPage />
    </ToastProvider>
  );
}

export default App;
