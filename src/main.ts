import {start} from './core-entry';
import './ui/rebuild.css';
import { clearSavedSession } from './ui/storage';
clearSavedSession();
start();
