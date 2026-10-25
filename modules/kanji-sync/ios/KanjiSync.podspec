Pod::Spec.new do |s|
  s.name           = 'KanjiSync'
  s.version        = '1.0.0'
  s.summary        = 'Syncs the app between your own devices over Multipeer Connectivity.'
  s.author         = ''
  s.homepage       = 'https://github.com/'
  s.license        = 'MIT'
  s.platforms      = { :ios => '15.1' }
  s.source         = { git: '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'
  s.frameworks = 'MultipeerConnectivity'

  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
  }

  s.source_files = '**/*.{h,m,swift}'
end
