import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter, Route, Routes, useSearchParams } from 'react-router-dom';
import { AuthProvider } from './lib/auth';
import { Shell } from './components/Shell';
import { HomePage, SearchPage } from './pages/Feed';
import { CommunityPage, ExplorePage } from './pages/Community';
import { PostPage } from './pages/PostPage';
import { AuthCallback, NotFound, ProfilePage, ResetPassword, SubmitPage } from './pages/Other';
import { BookRecipePage, RecipeBookPage } from './pages/RecipeBook';
import { ConversationPage, InboxPage, StartMessagePage } from './pages/Inbox';
import { ModPage } from './pages/ModPage';
import './styles.css';

function Search() {
  const [p] = useSearchParams();
  return <SearchPage key={p.get('q')} q={p.get('q') ?? ''} />;
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          <Route element={<Shell />}>
            <Route index element={<HomePage />} />
            <Route path="popular" element={<HomePage initial="top" />} />
            <Route path="new" element={<HomePage initial="new" />} />
            <Route path="top" element={<HomePage initial="top" />} />
            <Route path="communities" element={<ExplorePage />} />
            <Route path="search" element={<Search />} />
            <Route path="c/:slug" element={<CommunityPage />} />
            <Route path="c/:slug/:id/:title?" element={<PostPage />} />
            <Route path="u/:handle" element={<ProfilePage />} />
            <Route path="submit" element={<SubmitPage />} />
            <Route path="recipes" element={<RecipeBookPage />} />
            <Route path="recipes/:id" element={<BookRecipePage />} />
            <Route path="inbox" element={<InboxPage />} />
            <Route path="notifications" element={<InboxPage tab="notifications" />} />
            <Route path="messages" element={<InboxPage tab="messages" />} />
            <Route path="mod" element={<ModPage />} />
            <Route path="inbox/:id" element={<ConversationPage />} />
            <Route path="message/:handle" element={<StartMessagePage />} />
            <Route path="auth/callback" element={<AuthCallback />} />
            <Route path="auth/reset" element={<ResetPassword />} />
            <Route path="*" element={<NotFound />} />
          </Route>
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  </React.StrictMode>,
);
