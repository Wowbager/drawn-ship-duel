class ScanError(Exception):
    """Something the player can fix by taking another photo. The message is shown to them."""


NO_GRID = 'The squares are hard to see. Go closer, but keep one free square around the ship in the picture, and hold the phone steady.'
NO_PAPER = 'No squared paper found. Fill the frame with the page and keep it sharp.'
NO_DRAWING = 'No drawing found on the page. Use a pen that is clearly darker than the printed squares.'
NO_BLOCKS = 'No blocks found. Get the whole ship in the picture, from straight above, with the nose at the top.'
NO_MATCH = 'That close-up does not match the ship. Include some of the blocks around the blurry part.'
TOO_WIDE = 'With that close-up the page gets too large. Take a new photo of the whole ship instead.'
NOT_THIS_SIZE = 'No boxes can be read with squares of that size.'
NOT_A_PHOTO = 'That file could not be opened as a photo.'
TOO_LARGE = 'That photo is too large. Take a smaller one.'
TOO_DENSE = 'There are too many lines and squares in this picture. Go closer, so that only the ship is in it.'
