Pod::Spec.new do |s|
  s.name           = 'GarmentCutout'
  s.version        = '1.0.0'
  s.summary        = 'On-device background removal for clothing photos'
  s.description    = 'Expo module that lifts clothes off their background with Apple Vision'
  s.author         = ''
  s.homepage       = 'https://docs.expo.dev/modules/'
  s.platforms      = {
    :ios => '17.0'
  }
  s.swift_version  = '5.9'
  s.source         = { git: '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'
  s.frameworks = 'Vision', 'CoreImage', 'ImageIO', 'UniformTypeIdentifiers'
  s.libraries = 'compression'

  # Swift/Objective-C compatibility
  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
  }

  s.source_files = "**/*.{h,m,mm,swift,hpp,cpp}"
end
