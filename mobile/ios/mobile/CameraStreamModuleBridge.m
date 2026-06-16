#import <React/RCTBridgeModule.h>

@interface RCT_EXTERN_MODULE(CameraStreamModule, NSObject)

RCT_EXTERN_METHOD(startStreaming:(NSString *)ip
                  port:(NSInteger)port
                  width:(NSInteger)width
                  height:(NSInteger)height
                  resolve:(RCTPromiseResolveBlock)resolve
                  reject:(RCTPromiseRejectBlock)reject)

RCT_EXTERN_METHOD(stopStreaming:(RCTPromiseResolveBlock)resolve
                  reject:(RCTPromiseRejectBlock)reject)

@end
