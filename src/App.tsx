import { Route, Routes } from 'react-router-dom';
import { AppShell } from './layout/AppShell';
import { DashboardPage } from './features/dashboard/DashboardPage';
import { CpgListPage } from './features/cpgs/CpgListPage';
import { CpgFormPage } from './features/cpgs/CpgFormPage';
import { CpgRequestListPage } from './features/cpgrequests/CpgRequestListPage';
import { CpgApproverListPage } from './features/cpgapprovers/CpgApproverListPage';
import { CpgApproverFormPage } from './features/cpgapprovers/CpgApproverFormPage';

function App() {
  return (
    <Routes>
      <Route element={<AppShell />}>
        <Route index element={<CpgListPage />} />
        <Route path="cpgs/new" element={<CpgFormPage />} />
        <Route path="cpgs/:id/edit" element={<CpgFormPage />} />
        <Route path="dashboard" element={<DashboardPage />} />
        <Route path="cpg-requests" element={<CpgRequestListPage />} />
        <Route path="cpg-approvers" element={<CpgApproverListPage />} />
        <Route path="cpg-approvers/new" element={<CpgApproverFormPage />} />
        <Route path="cpg-approvers/:id/edit" element={<CpgApproverFormPage />} />
      </Route>
    </Routes>
  );
}

export default App;
