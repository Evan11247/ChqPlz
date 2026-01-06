import Layout from "./Layout.jsx";

import AccountSubscription from "./AccountSubscription";

import Admin from "./Admin";

import AdminNotes from "./AdminNotes";

import ConfirmUpgrade from "./ConfirmUpgrade";

import Dashboard from "./Dashboard";

import Documentation from "./Documentation";

import Home from "./Home";

import Invite from "./Invite";

import { BrowserRouter as Router, Route, Routes, useLocation } from 'react-router-dom';

const PAGES = {
    
    AccountSubscription: AccountSubscription,
    
    Admin: Admin,
    
    AdminNotes: AdminNotes,
    
    ConfirmUpgrade: ConfirmUpgrade,
    
    Dashboard: Dashboard,
    
    Documentation: Documentation,
    
    Home: Home,
    
    Invite: Invite,
    
}

function _getCurrentPage(url) {
    if (url.endsWith('/')) {
        url = url.slice(0, -1);
    }
    let urlLastPart = url.split('/').pop();
    if (urlLastPart.includes('?')) {
        urlLastPart = urlLastPart.split('?')[0];
    }

    const pageName = Object.keys(PAGES).find(page => page.toLowerCase() === urlLastPart.toLowerCase());
    return pageName || Object.keys(PAGES)[0];
}

// Create a wrapper component that uses useLocation inside the Router context
function PagesContent() {
    const location = useLocation();
    const currentPage = _getCurrentPage(location.pathname);
    
    return (
        <Layout currentPageName={currentPage}>
            <Routes>            
                
                    <Route path="/" element={<AccountSubscription />} />
                
                
                <Route path="/AccountSubscription" element={<AccountSubscription />} />
                
                <Route path="/Admin" element={<Admin />} />
                
                <Route path="/AdminNotes" element={<AdminNotes />} />
                
                <Route path="/ConfirmUpgrade" element={<ConfirmUpgrade />} />
                
                <Route path="/Dashboard" element={<Dashboard />} />
                
                <Route path="/Documentation" element={<Documentation />} />
                
                <Route path="/Home" element={<Home />} />
                
                <Route path="/Invite" element={<Invite />} />
                
            </Routes>
        </Layout>
    );
}

export default function Pages() {
    return (
        <Router>
            <PagesContent />
        </Router>
    );
}