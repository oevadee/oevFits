import { NativeModule, requireNativeModule } from 'expo';

declare class GarmentCutoutModule extends NativeModule<{}> {}

export default requireNativeModule<GarmentCutoutModule>('GarmentCutout');
