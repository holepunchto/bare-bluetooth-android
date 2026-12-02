cmake_minimum_required(VERSION 4.0)

find_package(cmake-bare REQUIRED PATHS node_modules/cmake-bare)
find_package(cmake-fetch REQUIRED PATHS node_modules/cmake-fetch)
find_package(cmake-android REQUIRED PATHS node_modules/cmake-android)

project(bare_bluetooth_android C CXX)

use_java()

fetch_package("github:holepunchto/libjstl#37ceb9a")
fetch_package("github:holepunchto/libjnitl#980b168")

add_bare_module(bare_bluetooth_android)

target_sources(
  ${bare_bluetooth_android}
  PRIVATE
    binding.cc
)

target_link_libraries(
  ${bare_bluetooth_android}
  PUBLIC
    jstl
    jnitl
)

set_target_properties(
  ${bare_bluetooth_android}
  PROPERTIES
  CXX_SCAN_FOR_MODULES OFF
)

find_android_jar(android_jar PLATFORM android-34)

set(CMAKE_JAVA_COMPILE_FLAGS --release 17)

add_dex(
  bare_bluetooth_classes
  OUTPUT_NAME classes
  SOURCES
    lib/ScanCallback.java
    lib/ScanHelper.java
    lib/GattCallback.java
    lib/GattServiceHelper.java
    lib/GattServerCallback.java
    lib/AdvertiseCallback.java
    lib/AdvertiseHelper.java
    lib/L2capConnector.java
    lib/L2capReader.java
    lib/L2capAcceptor.java
    lib/ErrorHelper.java
    lib/ThreadHelper.java
    lib/StateReceiver.java
  INCLUDE_JARS
    ${android_jar}
  PROGUARD_RULES
    bare-bluetooth-android.pro
)

bare_target(target)

bare_module_target("." module NAME name)

install(
  FILES
    $<TARGET_PROPERTY:bare_bluetooth_classes,JAR_FILE>
    $<TARGET_PROPERTY:bare_bluetooth_classes,DEX_FILE>
  DESTINATION ${target}/${name}
)
