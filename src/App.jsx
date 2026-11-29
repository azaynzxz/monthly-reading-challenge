import React, { Suspense, lazy } from 'react';
import { Routes, Route, Navigate, useLocation } from 'react-router-dom';
import LandingPage from './components/LandingPage';
import ReadingChallenge from './components/ReadingChallenge';
import PoemChallenge from './components/PoemChallenge';
import About from './components/About';
import Donate from './components/Donate';
import NotFound from './components/NotFound';
import ReviewPage from './components/ReviewPage';
import StoryRoulette from './components/StoryRoulette';
import Transcribe from './components/Transcribe';
// Hello microsite pages
import HelloLayout from './pages/hello/HelloLayout';
import HelloPage from './pages/hello/HelloPage';
import ShopPage from './pages/hello/ShopPage';
import FreebiesPage from './pages/hello/FreebiesPage';

const ProductCMS = lazy(() => import('./cms/ProductCMS'));

// Wrapper to check if path matches reading challenge pattern
const ReadingChallengeWrapper = () => {
    const location = useLocation();

    // If it's a static file request caught by SPA fallback or service worker, force native reload
    if (location.pathname === '/sitemap.xml' || location.pathname === '/robots.txt') {
        window.location.replace(location.pathname);
        return null;
    }

    // If it's the root path, redirect to landing (shouldn't happen but safety check)
    if (location.pathname === '/') {
        return <Navigate to="/" replace />;
    }

    // Check for quiz URL pattern: /quiz-m{month}-day{day}
    const quizMatch = location.pathname.match(/^\/quiz-m(\d+)-day(\d+)$/);
    if (quizMatch) {
        const month = quizMatch[1];
        const day = quizMatch[2];
        // Redirect to reading page with quiz parameter
        return <Navigate to={`/m${month}-day${day}?openQuiz=true`} replace />;
    }

    // Check for reading challenge pattern: /m{month}-day{day}
    const pathMatch = location.pathname.match(/^\/m(\d+)-day(\d+)$/);

    // If path doesn't match reading challenge pattern, redirect to 404
    if (!pathMatch) {
        return <NotFound />;
    }

    return <ReadingChallenge />;
};

function App() {
    return (
        <Routes>
            <Route path="/" element={<LandingPage />} />
            <Route path="/about" element={<About />} />
            <Route path="/donate" element={<Donate />} />
            <Route path="/review" element={<ReviewPage />} />
            <Route path="/roulette" element={<StoryRoulette />} />
            <Route path="/poem" element={<PoemChallenge />} />
            <Route path="/poem/:id" element={<PoemChallenge />} />
            <Route path="/transcribe" element={<Transcribe />} />
            {/* Hello microsite — nested inside HelloLayout for shared language context */}
            <Route element={<HelloLayout />}>
                <Route path="/hello" element={<HelloPage />} />
                <Route path="/hello/shop" element={<ShopPage />} />
                <Route path="/hello/shop/:slug" element={<ShopPage />} />
                <Route path="/hello/freebies" element={<FreebiesPage />} />
                <Route path="/hello/freebies/:slug" element={<FreebiesPage />} />
            </Route>
            {/* Digital Product CMS */}
            <Route
                path="/cms"
                element={
                    <Suspense
                        fallback={
                            <div className="min-h-screen bg-stone-50 flex items-center justify-center text-xs uppercase tracking-[0.25em] text-slate-400">
                                Loading CMS...
                            </div>
                        }
                    >
                        <ProductCMS />
                    </Suspense>
                }
            />
            {/* Match any path - ReadingChallengeWrapper will check if it's valid */}
            <Route path="/*" element={<ReadingChallengeWrapper />} />
        </Routes>
    );
}

export default App;

