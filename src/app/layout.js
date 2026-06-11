import './globals.css'
import TitleBar from './components/TitleBar'
import HeaderBranding from './components/HeaderBranding'

export const metadata = {
  title: 'ScanMate',
  description: 'Locate files, find junk, and analyze storage',
}

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>
        <TitleBar />
        <main className="container" style={{ paddingTop: "32px" }}>
          <header className="header">
            <div className="flex justify-between items-center">
              <div>
                <h1>ScanMate</h1>
                <p>Scan your disks, find junk files, and free up space</p>
              </div>
              <HeaderBranding />
            </div>
          </header>
          {children}
        </main>
      </body>
    </html>
  )
}
