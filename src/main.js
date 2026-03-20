import './style.css'
import { mountUI } from './ui.js'
import { createGame } from './game.js'

const root = document.querySelector('#app')
if (!root) throw new Error('#app missing')

const ui = mountUI(root)
const game = createGame(ui)

ui.restartBtn?.addEventListener('click', () => {
  game.start()
})

game.start()
