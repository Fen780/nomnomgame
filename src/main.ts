import "./style.css";
import { createGame } from "./game/config";
import { setupTouchControls } from "./game/touchInput";

setupTouchControls();
createGame("game");
