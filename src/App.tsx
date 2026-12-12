import { BrowserRouter, Routes, Route } from 'react-router-dom'
import Navbar from './components/layout/Navbar'
import Shop from './pages/Shop'
import Map from './pages/Map'
import Cosmetics from './pages/Cosmetics'
import Stats from './pages/Stats'
import Islands from './pages/Islands'
import News from './pages/News'
import Playlists from './pages/Playlists'
import Status from './pages/Status'
import NotFound from './pages/NotFound'
import './index.css'

function App() {
  return (
    <BrowserRouter>
      <Navbar />
      <div className="pt-14">
        <Routes>
          <Route path="/"           element={<Shop />}      />
          <Route path="/map"        element={<Map />}       />
          <Route path="/cosmetics"  element={<Cosmetics />} />
          <Route path="/stats"      element={<Stats />}     />
          <Route path="/islands"    element={<Islands />}   />
          <Route path="/news"       element={<News />}      />
          <Route path="/playlists"  element={<Playlists />} />
          <Route path="/status"     element={<Status />}    />
          <Route path="*"           element={<NotFound />}  />
        </Routes>
      </div>
    </BrowserRouter>
  )
}

export default App