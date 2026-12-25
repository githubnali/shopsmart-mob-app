import { Image, type ImageProps } from 'expo-image';
import { StyleSheet, View, type ViewStyle } from 'react-native';

import type { CollageTile } from './slides';

// Measured on the 375-wide design: the collage is 335 × 403.
const DESIGN_WIDTH = 335;
export const COLLAGE_RATIO = 403 / DESIGN_WIDTH; // height ÷ width

type CollageProps = {
  tiles: [CollageTile, CollageTile, CollageTile];
  width: number;
  height: number;
};

/** The 3-photo collage at the top of each onboarding slide. Only its four outer corners are rounded. */
export function Collage({ tiles, width, height }: CollageProps) {
  const [main, topRight, bottomRight] = tiles;
  const scale = width / DESIGN_WIDTH;
  const gap = 12 * scale;

  return (
    <View style={[styles.row, { width, height, gap, borderRadius: 13 * scale }]}>
      {/* If a short screen crops the photos, anchoring them keeps the corner brackets visible. */}
      <Tile tile={main} style={styles.mainTile} position="top left" />
      <View style={[styles.column, { gap }]}>
        <Tile tile={topRight} style={styles.half} position="top right" />
        <Tile tile={bottomRight} style={styles.half} position="center" />
      </View>
    </View>
  );
}

type TileProps = { tile: CollageTile; style: ViewStyle; position: ImageProps['contentPosition'] };

function Tile({ tile, style, position }: TileProps) {
  return (
    <View style={[style, { backgroundColor: tile.placeholderColor }]}>
      <Image
        source={tile.image}
        style={StyleSheet.absoluteFill}
        contentFit="cover"
        contentPosition={position}
        accessibilityLabel={tile.label}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', overflow: 'hidden' },
  mainTile: { flex: 181.5 },
  column: { flex: 141.5 },
  half: { flex: 1 },
});
