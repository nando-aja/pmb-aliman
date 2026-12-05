import { render } from "preact";
import { useEffect, useState } from "preact/hooks";
import "./index.css";
import Home from "./pages/Home";
import Daftar from "./pages/Daftar";
import Status from "./pages/Status";
import Kartu from "./pages/Kartu";

const rute = () => location.hash.replace(/^#/, "") || "/";

function App() {
  const [r, setR] = useState(rute());
  useEffect(() => {
    const f = () => { setR(rute()); window.scrollTo(0, 0); };
    addEventListener("hashchange", f);
    return () => removeEventListener("hashchange", f);
  }, []);
  if (r === "/daftar") return <Daftar />;
  if (r === "/status") return <Status />;
  if (r.startsWith("/k/")) return <Kartu token={r.slice(3)} />;
  return <Home />;
}

render(<App />, document.getElementById("app")!);
